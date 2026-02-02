interface Props {
  open: boolean;
  onClose: () => void;
}

export default function CreatePostModal({ open, onClose }: Props) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      style={{ paddingTop: 'var(--safe-area-inset-top)', paddingBottom: 'var(--safe-area-inset-bottom)' }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl bg-[var(--tg-theme-bg-color)] shadow-xl">
        <div className="flex items-center justify-between border-b border-[var(--tg-theme-hint-color)]/20 px-4 py-3">
          <h2 className="text-lg font-semibold text-[var(--tg-theme-text-color)]">Create post</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-[var(--tg-theme-hint-color)] hover:bg-[var(--tg-theme-secondary-bg-color)]"
            aria-label="Close"
          >
            ✕
          </button>
        </div>
        <div className="p-4">
          <p className="text-[var(--tg-theme-text-color)]">
            Forward or send the message to the bot. It will be saved as one of your advertiser posts.
          </p>
          <p className="mt-2 text-sm text-[var(--tg-theme-hint-color)]">
            Open the bot in Telegram, then send or forward any message (text, photo, etc.) to the bot. The post will appear in your list once saved.
          </p>
        </div>
      </div>
    </div>
  );
}
