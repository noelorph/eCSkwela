export function LoadingSpinner({ status, fill = false }: { status: string; fill?: boolean }) {
  return (
    <div className={`grid min-h-12 place-items-center${fill ? " absolute inset-0" : ""}`}>
      <span className="action-spinner action-spinner-static" aria-hidden="true" />
      <p className="sr-only" role="status">{status}</p>
    </div>
  );
}
