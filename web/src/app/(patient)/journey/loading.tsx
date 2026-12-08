export default function Loading() {
  return (
    <main className="p-shell" aria-busy="true">
      <div className="success">
        <span className="spinner" style={{ color: "var(--blue-500)", width: 28, height: 28 }} aria-hidden />
      </div>
    </main>
  );
}
