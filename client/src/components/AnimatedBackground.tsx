export function AnimatedBackground() {
  return (
    <div
      className="dd-bg-layer pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      <div className="dd-blob dd-blob-one" />
      <div className="dd-blob dd-blob-two" />
    </div>
  );
}
