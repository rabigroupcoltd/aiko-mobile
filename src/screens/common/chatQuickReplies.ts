export type ChatSide = 'customer' | 'rider';

/** One-tap messages shown above the chat's text field. */
export const QUICK_REPLIES: Record<ChatSide, string[]> = {
  customer: [
    'Where are you?',
    'How far are you?',
    "I'm at the pickup point",
    "I'm coming out now",
    'Please call me',
    'Thank you!',
  ],
  rider: [
    "I'm on my way",
    "I've arrived at the pickup",
    "I'm outside",
    'Where are you?',
    "I'll be there in 5 minutes",
    'Please call me',
    'Delivered, thank you!',
  ],
};
