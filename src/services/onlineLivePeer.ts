import { VALID_EMOJI_IDS } from '../data/emojis';
import { EmojiId, LobbyReaction } from '../types';
import { updateOnlineRtcSignal } from './lobby';

interface OnlineLivePeerOptions {
  roomId: string;
  role: 'host' | 'guest';
  onRemoteFrame: (frame: string) => void;
  onReaction?: (reaction: LobbyReaction) => void;
  onStatusChange?: (connected: boolean) => void;
}

const RTC_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
    { urls: 'stun:stun.cloudflare.com:3478' },
  ],
  iceCandidatePoolSize: 2,
};

function compactRtcSdp(rawSdp: string): string {
  const lines = rawSdp.replace(/\r\n/g, '\n').split('\n');
  const kept: string[] = [];
  let candCount = 0;
  for (const line of lines) {
    if (!line) continue;
    if (
      line.startsWith('v=') ||
      line.startsWith('o=') ||
      line.startsWith('s=') ||
      line.startsWith('t=') ||
      line.startsWith('a=group:') ||
      line.startsWith('m=application') ||
      line.startsWith('c=') ||
      line.startsWith('a=ice-ufrag:') ||
      line.startsWith('a=ice-pwd:') ||
      line.startsWith('a=ice-options:') ||
      line.startsWith('a=fingerprint:') ||
      line.startsWith('a=setup:') ||
      line.startsWith('a=mid:') ||
      line.startsWith('a=sctp-port:') ||
      line.startsWith('a=max-message-size:') ||
      line.startsWith('a=end-of-candidates')
    ) {
      kept.push(line);
      continue;
    }
    if (line.startsWith('a=candidate:') && !line.toLowerCase().includes(' tcp ') && candCount < 8) {
      kept.push(line);
      candCount += 1;
    }
  }
  return kept.join('\r\n') + '\r\n';
}

function gatherIceBriefly(pc: RTCPeerConnection, maxWaitMs = 1800): Promise<string> {
  return new Promise((resolve) => {
    let done = false;
    let graceTimer: number | null = null;
    const finish = () => {
      if (done) return;
      done = true;
      if (graceTimer !== null) window.clearTimeout(graceTimer);
      window.clearTimeout(hardTimer);
      pc.removeEventListener('icegatheringstatechange', onState);
      pc.removeEventListener('icecandidate', onCand);
      resolve(pc.localDescription?.sdp ?? '');
    };
    const onState = () => {
      if (pc.iceGatheringState === 'complete') finish();
    };
    const onCand = (ev: RTCPeerConnectionIceEvent) => {
      if (ev.candidate?.candidate?.includes(' srflx ')) {
        if (graceTimer === null) {
          graceTimer = window.setTimeout(finish, 260);
        }
      }
    };
    const hardTimer = window.setTimeout(finish, maxWaitMs);
    pc.addEventListener('icegatheringstatechange', onState);
    pc.addEventListener('icecandidate', onCand);
    if (pc.iceGatheringState === 'complete') finish();
  });
}

function encodeSignalSdp(sdp: string, sessionKey: string): string {
  return JSON.stringify({ k: sessionKey, sdp: compactRtcSdp(sdp) });
}

function decodeSignalSdp(raw: string): { k: string; sdp: string } | null {
  if (!raw || raw.length < 20) return null;
  try {
    const parsed = JSON.parse(raw) as { k?: unknown; sdp?: unknown };
    if (typeof parsed.k === 'string' && typeof parsed.sdp === 'string' && parsed.sdp.length >= 20) {
      return { k: parsed.k, sdp: parsed.sdp };
    }
    return null;
  } catch {
    return null;
  }
}

export class OnlineLivePeer {
  private readonly roomId: string;
  private readonly role: 'host' | 'guest';
  private readonly onRemoteFrame: (frame: string) => void;
  private readonly onReaction?: (reaction: LobbyReaction) => void;
  private readonly onStatusChange?: (connected: boolean) => void;
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private closed = false;
  private sessionKey: string;
  private appliedRemoteSig = '';
  private sentSignal = false;
  private handlingRemote = false;

  constructor(opts: OnlineLivePeerOptions) {
    this.roomId = opts.roomId;
    this.role = opts.role;
    this.onRemoteFrame = opts.onRemoteFrame;
    this.onReaction = opts.onReaction;
    this.onStatusChange = opts.onStatusChange;
    this.sessionKey = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    if (this.role === 'host') {
      void this.initHostOffer();
    }
  }

  private attachChannel(channel: RTCDataChannel) {
    this.dc = channel;
    channel.onopen = () => {
      if (!this.closed) this.onStatusChange?.(true);
    };
    channel.onclose = () => {
      if (!this.closed) this.onStatusChange?.(false);
    };
    channel.onerror = () => {
      if (!this.closed) this.onStatusChange?.(false);
    };
    channel.onmessage = (ev) => {
      if (this.closed) return;
      try {
        const msg = JSON.parse(String(ev.data)) as {
          type?: string;
          frame?: string;
          reaction?: { id?: unknown; seq?: unknown };
        };
        if (
          msg.type === 'live_frame' &&
          typeof msg.frame === 'string' &&
          msg.frame.startsWith('data:image/')
        ) {
          this.onRemoteFrame(msg.frame);
          return;
        }
        if (
          msg.type === 'reaction' &&
          msg.reaction &&
          typeof msg.reaction.id === 'string' &&
          VALID_EMOJI_IDS.has(msg.reaction.id as EmojiId) &&
          typeof msg.reaction.seq === 'number'
        ) {
          this.onReaction?.({
            id: msg.reaction.id as EmojiId,
            seq: Math.max(1, Math.round(msg.reaction.seq)),
          });
        }
      } catch {
        // Ignore malformed packets
      }
    };
  }

  private async initHostOffer() {
    if (this.closed || this.sentSignal || typeof RTCPeerConnection === 'undefined') return;
    this.sentSignal = true;
    try {
      const pc = new RTCPeerConnection(RTC_CONFIG);
      this.pc = pc;
      const channel = pc.createDataChannel('arcadebox-live', {
        ordered: true,
      });
      this.attachChannel(channel);
      const offer = await pc.createOffer();
      if (this.closed) return;
      await pc.setLocalDescription(offer);
      const gathered = await gatherIceBriefly(pc, 1750);
      if (this.closed) return;
      const encoded = encodeSignalSdp(gathered || offer.sdp || '', this.sessionKey);
      if (encoded.length <= 3200) {
        await updateOnlineRtcSignal({
          roomId: this.roomId,
          role: 'host',
          signal: encoded,
        });
      }
    } catch {
      // Fallback telemetry canvas stays active automatically
    }
  }

  async syncSignals(hostRtcSignal: string, guestRtcSignal: string) {
    if (this.closed || this.handlingRemote || typeof RTCPeerConnection === 'undefined') return;
    if (this.role === 'host') {
      const parsed = decodeSignalSdp(guestRtcSignal);
      if (!parsed || parsed.k !== this.sessionKey) return;
      if (!this.pc || this.pc.signalingState !== 'have-local-offer') return;
      const sigKey = `${parsed.k}:${parsed.sdp.slice(0, 48)}`;
      if (this.appliedRemoteSig === sigKey) return;
      this.appliedRemoteSig = sigKey;
      this.handlingRemote = true;
      try {
        await this.pc.setRemoteDescription({ type: 'answer', sdp: parsed.sdp });
      } catch {
        // Non-fatal NAT mismatch
      } finally {
        this.handlingRemote = false;
      }
      return;
    }

    const parsedOffer = decodeSignalSdp(hostRtcSignal);
    if (!parsedOffer) return;
    const offerSigKey = `${parsedOffer.k}:${parsedOffer.sdp.slice(0, 48)}`;
    if (this.appliedRemoteSig === offerSigKey) return;
    this.appliedRemoteSig = offerSigKey;
    this.handlingRemote = true;
    try {
      this.resetPeer();
      const pc = new RTCPeerConnection(RTC_CONFIG);
      this.pc = pc;
      pc.ondatachannel = (ev) => {
        this.attachChannel(ev.channel);
      };
      await pc.setRemoteDescription({ type: 'offer', sdp: parsedOffer.sdp });
      if (this.closed) return;
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      const gathered = await gatherIceBriefly(pc, 1750);
      if (this.closed) return;
      const encoded = encodeSignalSdp(gathered || answer.sdp || '', parsedOffer.k);
      if (encoded.length <= 3200) {
        await updateOnlineRtcSignal({
          roomId: this.roomId,
          role: 'guest',
          signal: encoded,
        });
      }
    } catch {
      // Fallback telemetry canvas stays active automatically
    } finally {
      this.handlingRemote = false;
    }
  }

  sendFrame(frame: string) {
    if (this.closed || !this.dc || this.dc.readyState !== 'open') return;
    if (!frame.startsWith('data:image/') || frame.length > 32000) return;
    if (this.dc.bufferedAmount > 32000) return;
    try {
      this.dc.send(JSON.stringify({ type: 'live_frame', frame }));
    } catch {
      // Ignore transient send errors
    }
  }

  sendReaction(reaction: LobbyReaction): boolean {
    if (this.closed || !this.dc || this.dc.readyState !== 'open') return false;
    try {
      this.dc.send(JSON.stringify({ type: 'reaction', reaction }));
      return true;
    } catch {
      return false;
    }
  }

  private resetPeer() {
    if (this.dc) {
      try {
        this.dc.onopen = null;
        this.dc.onclose = null;
        this.dc.onerror = null;
        this.dc.onmessage = null;
        this.dc.close();
      } catch {
        // Ignore
      }
      this.dc = null;
    }
    if (this.pc) {
      try {
        this.pc.ondatachannel = null;
        this.pc.close();
      } catch {
        // Ignore
      }
      this.pc = null;
    }
  }

  close() {
    this.closed = true;
    this.onStatusChange?.(false);
    this.resetPeer();
  }
}
