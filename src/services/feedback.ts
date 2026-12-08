import { User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

export type FeedbackCategory = 'general' | 'gameplay' | 'bug' | 'idea';

export const FEEDBACK_TARGET_EMAIL = 'ridjobs69@gmail.com';

export interface SubmitFeedbackInput {
  user: User | null;
  authorName: string;
  category: FeedbackCategory;
  rating: number;
  message: string;
}

export interface SubmitFeedbackResult {
  savedToCloud: boolean;
  feedbackId: string;
}

function generateFeedbackId(): string {
  const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `fb_${Date.now().toString(36)}_${rand}`;
}

export function buildFeedbackMailtoHref(input: {
  authorName: string;
  category: FeedbackCategory;
  rating: number;
  message: string;
}): string {
  const safeName = input.authorName.trim() || 'ArcadeBox Player';
  const subject = encodeURIComponent(
    `[ArcadeBox Feedback - ${input.category.toUpperCase()}] ${input.rating}/5 Stars from ${safeName}`
  );
  const bodyText = [
    `Player: ${safeName}`,
    `Category: ${input.category}`,
    `Rating: ${input.rating} / 5`,
    '',
    'Feedback:',
    input.message.trim(),
  ].join('\n');
  return `mailto:${FEEDBACK_TARGET_EMAIL}?subject=${subject}&body=${encodeURIComponent(bodyText)}`;
}

export async function submitPlayerFeedback(
  input: SubmitFeedbackInput
): Promise<SubmitFeedbackResult> {
  const feedbackId = generateFeedbackId();
  const cleanedMsg = input.message.trim().slice(0, 800);
  const cleanedAuthor = input.authorName.trim().slice(0, 24) || 'Player One';
  const safeRating = Math.max(1, Math.min(5, Math.round(input.rating)));

  if (!input.user || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { savedToCloud: false, feedbackId };
  }

  const path = `feedback/${feedbackId}`;
  try {
    await setDoc(doc(db, 'feedback', feedbackId), {
      feedbackId,
      uid: input.user.uid,
      authorName: cleanedAuthor,
      targetEmail: FEEDBACK_TARGET_EMAIL,
      category: input.category,
      rating: safeRating,
      message: cleanedMsg,
      createdAt: serverTimestamp(),
    });
    return { savedToCloud: true, feedbackId };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}
