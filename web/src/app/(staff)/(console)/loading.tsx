export default function Loading() {
  return (
    <div className="page" aria-busy="true">
      <div style={{ display: "grid", placeItems: "center", minHeight: "40vh", color: "var(--blue-500)" }}>
        <span className="spinner" style={{ width: 26, height: 26 }} aria-hidden />
      </div>
    </div>
  );
}
