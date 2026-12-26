const Icon = ({ children }: { children: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
export const CheckIcon = () => <Icon><path d="M5 13l4.5 4.5L19 7" /></Icon>;
export const PlusIcon = () => <Icon><path d="M12 5v14M5 12h14" /></Icon>;
export const PlayIcon = () => <Icon><path d="M8 5l11 7-11 7z" fill="currentColor" /></Icon>;
export const LikeIcon = () => <Icon><path d="M7 11v9H4v-9zM7 11l4-7c2 0 3 1 2.500 3L13 10h6l-1.500 10H7" /></Icon>;
export const DislikeIcon = () => <Icon><path d="M17 13V4h3v9zM17 13l-4 7c-2 0-3-1-2.500-3l.5-3H5L6.500 4H17" /></Icon>;
