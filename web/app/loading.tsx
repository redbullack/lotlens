export default function Loading() {
  return (
    <div role="status" className="animate-pulse space-y-6 motion-reduce:animate-none">
      <span className="sr-only">불러오는 중</span>
      <div className="h-12 w-2/3 rounded-md bg-panel" />
      <div className="h-72 rounded-md bg-panel" />
      <div className="h-48 rounded-md bg-panel" />
    </div>
  );
}
