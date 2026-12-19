export default function Brand() {
  return (
    <strong className="brand">
      <svg aria-hidden width="36" height="36" viewBox="0 0 40 40" fill="none">
        <rect width="40" height="40" rx="12" fill="var(--accent)" />
        <path
          d="M9 22V13L20 8L31 13V22M10 26L20 31L30 26M15 16V22L20 25L25 22V16"
          stroke="var(--accent-contrast)"
          strokeWidth="3"
          strokeLinejoin="round"
        />
      </svg>
      CampusHub
    </strong>
  );
}
