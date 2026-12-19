export function AnimatedBackground() {
  return (
    <div
      className="dd-bg-base pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      <div className="dd-blob dd-blob-blue" />
      <div className="dd-blob dd-blob-violet" />
      <div className="dd-blob dd-blob-teal" />
    </div>
  );
}
