import { useState } from 'react';
import { Check, Coins, Lock, Palette, Play, ShoppingBag, Smile, Sparkles, UserCheck } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { EMOJI_MAP, EMOJI_OPTIONS } from '../../data/emojis';
import { EmojiId } from '../../types';
import { AVATAR_OPTIONS, COLOR_THEME_OPTIONS, PlayerAvatar } from '../ui/Avatars';

export function StoreScreen() {
  const {
    profile,
    setAvatar,
    purchaseAvatar,
    purchaseColorTheme,
    purchaseEmoji,
    swapEquippedEmojiSlot,
    selectAccentColor,
    setActiveTab,
  } = useApp();

  const [section, setSection] = useState<'avatars' | 'emojis' | 'colors'>('avatars');
  const [previewNonce, setPreviewNonce] = useState<Partial<Record<EmojiId, number>>>({});
  const [selectedEmojiSlot, setSelectedEmojiSlot] = useState<number>(0);

  const freeAvatars = AVATAR_OPTIONS.filter((a) => a.price === 0);
  const classicPaidAvatars = AVATAR_OPTIONS.filter((a) => a.price > 0 && !a.animated);
  const animatedAvatars = AVATAR_OPTIONS.filter((a) => a.animated);
  const freeEmojis = EMOJI_OPTIONS.filter((e) => e.price === 0);
  const storeEmojis = EMOJI_OPTIONS.filter((e) => e.price > 0);
  const unlockedEmojis = profile.unlockedEmojis ?? freeEmojis.map((e) => e.id);
  const equippedEmojis = (profile.equippedEmojis ?? freeEmojis.map((e) => e.id)).slice(0, 5);

  const triggerEmojiPreview = (id: EmojiId) => {
    setPreviewNonce((prev) => ({ ...prev, [id]: (prev[id] ?? 0) + 1 }));
  };

  const renderEmojiCard = (opt: (typeof EMOJI_OPTIONS)[number]) => {
    const unlocked = unlockedEmojis.includes(opt.id);
    const equippedSlot = equippedEmojis.indexOf(opt.id);
    const isEquipped = equippedSlot >= 0;
    const canAfford = profile.coins >= opt.price;
    const nonce = previewNonce[opt.id] ?? 0;

    return (
      <div
        key={opt.id}
        className={`rounded-3xl border p-4 flex flex-col justify-between gap-3 transition-all ${
          isEquipped
            ? 'bg-blue-600/12 border-blue-500 ring-1 ring-blue-500/40'
            : unlocked
              ? 'bg-white dark:bg-[#0D1426] border-blue-500/35'
              : 'bg-white dark:bg-[#0D1426] border-slate-200 dark:border-slate-800/90'
        }`}
      >
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => triggerEmojiPreview(opt.id)}
            title="Tap to preview animation"
            className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-white/[0.05] border border-slate-200 dark:border-white/10 flex items-center justify-center shrink-0 cursor-pointer hover:scale-105 transition-transform"
          >
            <span
              key={`${opt.id}-${nonce}`}
              className={`text-3xl leading-none select-none inline-block ${opt.animClass}`}
            >
              {opt.char}
            </span>
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white truncate">
                {opt.label}
              </h3>
              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold uppercase tracking-wider text-sky-500">
                <Sparkles className="w-3 h-3" />
                Animated
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {opt.description}
            </p>
            <p className="mt-1.5 font-mono text-xs font-bold tabular-nums">
              {isEquipped ? (
                <span className="text-blue-500 dark:text-sky-400">
                  Equipped · Slot {equippedSlot + 1}
                </span>
              ) : opt.price === 0 ? (
                <span className="text-emerald-500">Free Lobby Starter</span>
              ) : unlocked ? (
                <span className="text-emerald-500">Owned</span>
              ) : (
                <span className={canAfford ? 'text-amber-500' : 'text-slate-400'}>
                  {opt.price} Coins
                </span>
              )}
            </p>
          </div>
        </div>

        {isEquipped ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => triggerEmojiPreview(opt.id)}
              className="min-h-[40px] rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 font-display font-bold text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              Preview
            </button>
            <div className="min-h-[40px] rounded-xl bg-emerald-500/15 text-emerald-500 font-display font-bold text-xs flex items-center justify-center gap-1">
              <Check className="w-3.5 h-3.5" />
              Slot {equippedSlot + 1}
            </div>
          </div>
        ) : unlocked ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => triggerEmojiPreview(opt.id)}
              className="min-h-[40px] rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 text-slate-700 dark:text-slate-200 font-display font-bold text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <Play className="w-3.5 h-3.5" />
              Preview
            </button>
            <button
              type="button"
              onClick={() => {
                swapEquippedEmojiSlot(selectedEmojiSlot, opt.id);
                triggerEmojiPreview(opt.id);
              }}
              className="min-h-[40px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-display font-bold text-xs flex items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <Smile className="w-3.5 h-3.5" />
              Put Slot {selectedEmojiSlot + 1}
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              const ok = purchaseEmoji(opt.id);
              if (ok) triggerEmojiPreview(opt.id);
            }}
            className={`w-full min-h-[40px] rounded-xl font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              canAfford
                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
            }`}
          >
            {canAfford ? <Coins className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            {canAfford ? `Unlock · ${opt.price}` : `Need ${opt.price} Coins`}
          </button>
        )}
      </div>
    );
  };

  const renderAvatarCard = (opt: (typeof AVATAR_OPTIONS)[number]) => {
    const unlocked = profile.unlockedAvatars.includes(opt.id);
    const equipped = profile.avatarId === opt.id;
    const canAfford = profile.coins >= opt.price;

    return (
      <div
        key={opt.id}
        className={`rounded-3xl border p-4 flex flex-col justify-between gap-3 transition-all ${
          equipped
            ? 'bg-blue-600/12 border-blue-500 ring-1 ring-blue-500/40'
            : 'bg-white dark:bg-[#0D1426] border-slate-200 dark:border-slate-800/90'
        }`}
      >
        <div className="flex items-start gap-3">
          <PlayerAvatar avatarId={opt.id} size={56} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="font-display text-sm font-extrabold text-slate-900 dark:text-white truncate">
                {opt.label}
              </h3>
              {opt.animated && (
                <span className="inline-flex items-center gap-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-500">
                  <Sparkles className="w-3 h-3" />
                  {opt.pace === 'slow' ? 'Calm' : 'Energetic'}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              {opt.description}
            </p>
            <p className="mt-1.5 font-mono text-xs font-bold tabular-nums">
              {opt.price === 0 ? (
                <span className="text-emerald-500">Free</span>
              ) : unlocked ? (
                <span className="text-emerald-500">Owned</span>
              ) : (
                <span className={canAfford ? 'text-amber-500' : 'text-slate-400'}>
                  {opt.price} Coins
                </span>
              )}
            </p>
          </div>
        </div>

        {equipped ? (
          <button
            type="button"
            disabled
            className="w-full min-h-[40px] rounded-xl bg-emerald-500/15 text-emerald-500 font-display font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <Check className="w-4 h-4" />
            Equipped
          </button>
        ) : unlocked ? (
          <button
            type="button"
            onClick={() => setAvatar(opt.id)}
            className="w-full min-h-[40px] rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <UserCheck className="w-4 h-4" />
            Equip
          </button>
        ) : (
          <button
            type="button"
            onClick={() => purchaseAvatar(opt.id)}
            className={`w-full min-h-[40px] rounded-xl font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
              canAfford
                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-sm'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
            }`}
          >
            {canAfford ? <Coins className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
            {canAfford ? `Unlock · ${opt.price}` : `Need ${opt.price} Coins`}
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-24 md:pb-12 space-y-6">
      {/* Store Banner */}
      <section className="rounded-3xl bg-[#060913] border border-blue-500/35 p-5 sm:p-6 text-white shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-400">
            <ShoppingBag className="w-3.5 h-3.5" />
            ArcadeBox Store
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold mt-1">
            Avatars, Emojis &amp; Colors
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Earn <span className="font-bold text-amber-400">+5 to +55 Coins</span> per match based on your score &amp; difficulty to unlock avatars, animated lobby emojis, and colors.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="px-4 py-2.5 rounded-2xl bg-[#0D1426] border border-amber-400/40 flex items-center gap-2.5">
            <Coins className="w-5 h-5 text-amber-400" />
            <div>
              <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                Your Coins
              </p>
              <p className="font-mono text-lg font-extrabold text-amber-300 tabular-nums leading-tight">
                {profile.coins.toLocaleString()}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('games')}
            className="min-h-[44px] px-4 py-2 rounded-2xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold cursor-pointer transition-colors"
          >
            Play to Earn
          </button>
        </div>
      </section>

      {/* Section Switcher */}
      <div className="flex flex-wrap items-center gap-1.5 p-1 rounded-2xl bg-slate-200/70 dark:bg-[#0D1426] border border-slate-200 dark:border-slate-800 self-start w-fit">
        <button
          type="button"
          onClick={() => setSection('avatars')}
          className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
            section === 'avatars'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          Avatars ({profile.unlockedAvatars.length}/{AVATAR_OPTIONS.length})
        </button>
        <button
          type="button"
          onClick={() => setSection('emojis')}
          className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
            section === 'emojis'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Smile className="w-3.5 h-3.5" />
          Lobby Emojis ({unlockedEmojis.length}/{EMOJI_OPTIONS.length})
        </button>
        <button
          type="button"
          onClick={() => setSection('colors')}
          className={`min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
            section === 'colors'
              ? 'bg-blue-600 text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-400'
          }`}
        >
          <Palette className="w-3.5 h-3.5" />
          App Colors ({profile.unlockedColors.length}/{COLOR_THEME_OPTIONS.length})
        </button>
      </div>

      {section === 'avatars' ? (
        <div key="store-avatars" className="space-y-6 animate-screen-reveal">
          {/* Animated Avatars */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                Animated Legends
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {animatedAvatars.map(renderAvatarCard)}
            </div>
          </section>

          {/* Coin-Unlocked Classic Avatars */}
          <section className="space-y-3">
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              Pro Collection
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {classicPaidAvatars.map(renderAvatarCard)}
            </div>
          </section>

          {/* 5 Free Starter Avatars */}
          <section className="space-y-3">
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              5 Free Starter Avatars
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {freeAvatars.map(renderAvatarCard)}
            </div>
          </section>
        </div>
      ) : section === 'emojis' ? (
        <div key="store-emojis" className="space-y-6 animate-screen-reveal">
          {/* Active 5-Emoji Game Loadout Bar */}
          <section className="rounded-3xl bg-white dark:bg-[#0D1426] border border-blue-500/35 p-4 sm:p-5 space-y-3 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  Active 5-Emoji Game Loadout
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Only 5 emojis can be carried into each match. Tap a slot below, then tap any unlocked emoji to swap it in.
                </p>
              </div>
              <span className="px-2.5 py-1 rounded-lg bg-blue-600/15 text-blue-600 dark:text-sky-400 text-[11px] font-bold">
                Editing Slot {selectedEmojiSlot + 1}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {Array.from({ length: 5 }, (_, idx) => {
                const eid = equippedEmojis[idx];
                const opt = eid ? EMOJI_MAP[eid] : null;
                const isSelected = selectedEmojiSlot === idx;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedEmojiSlot(idx)}
                    className={`rounded-2xl py-2.5 px-2 border-2 flex flex-col items-center gap-1 transition cursor-pointer ${
                      isSelected
                        ? 'border-blue-500 bg-blue-600/15 ring-2 ring-blue-500/30'
                        : 'border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.03] hover:border-blue-400/50'
                    }`}
                  >
                    <span className="text-[10px] font-extrabold uppercase text-slate-400">
                      Slot {idx + 1}
                    </span>
                    <span className="text-2xl leading-none">
                      {opt ? opt.char : '➕'}
                    </span>
                    <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 truncate max-w-full">
                      {opt ? opt.label : 'Empty'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                Collectible Lobby Emojis
              </h2>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Buy extra animated reactions to swap into your 5 match slots before any Online or Wi-Fi Hotspot game starts.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {storeEmojis.map(renderEmojiCard)}
            </div>
          </section>

          <section className="space-y-3">
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              5 Free Default Lobby Emojis
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {freeEmojis.map(renderEmojiCard)}
            </div>
          </section>
        </div>
      ) : (
        <div
          key="store-colors"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 animate-screen-reveal"
        >
          {COLOR_THEME_OPTIONS.map((themeOpt) => {
            const unlocked = profile.unlockedColors.includes(themeOpt.id);
            const active = profile.accentColor === themeOpt.id;
            const canAfford = profile.coins >= themeOpt.price;

            return (
              <div
                key={themeOpt.id}
                className={`rounded-3xl border p-5 flex flex-col justify-between gap-4 transition-all ${
                  active
                    ? 'bg-blue-600/12 border-blue-500 ring-1 ring-blue-500/40'
                    : 'bg-white dark:bg-[#0D1426] border-slate-200 dark:border-slate-800/90'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <div
                    className="w-14 h-14 rounded-2xl shrink-0 border border-white/20 shadow-md flex items-center justify-center"
                    style={{
                      background: `linear-gradient(135deg, ${themeOpt.primaryHex}, ${themeOpt.secondaryHex})`,
                    }}
                  >
                    <Palette className="w-6 h-6 text-white drop-shadow" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                      {themeOpt.label}
                    </h3>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {themeOpt.description}
                    </p>
                    <p className="mt-1.5 font-mono text-xs font-bold tabular-nums">
                      {themeOpt.price === 0 ? (
                        <span className="text-emerald-500">Free Default</span>
                      ) : unlocked ? (
                        <span className="text-emerald-500">Unlocked</span>
                      ) : (
                        <span className={canAfford ? 'text-amber-500' : 'text-slate-400'}>
                          {themeOpt.price} Coins
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                {active ? (
                  <button
                    type="button"
                    disabled
                    className="w-full min-h-[42px] rounded-xl bg-emerald-500/15 text-emerald-500 font-display font-bold text-xs flex items-center justify-center gap-1.5"
                  >
                    <Check className="w-4 h-4" />
                    Active Theme
                  </button>
                ) : unlocked ? (
                  <button
                    type="button"
                    onClick={() => selectAccentColor(themeOpt.id)}
                    className="w-full min-h-[42px] rounded-xl text-white font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90"
                    style={{ backgroundColor: themeOpt.primaryHex }}
                  >
                    <Palette className="w-4 h-4" />
                    Apply Color
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => purchaseColorTheme(themeOpt.id)}
                    className={`w-full min-h-[42px] rounded-xl font-display font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      canAfford
                        ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-sm'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {canAfford ? <Coins className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    {canAfford ? `Unlock · ${themeOpt.price}` : `Need ${themeOpt.price} Coins`}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
