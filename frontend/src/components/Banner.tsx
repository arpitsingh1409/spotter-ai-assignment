export default function Banner({ message }: { message: string }) {
  return (
    <div role="alert" className="rounded-md border-l-4 border-ink bg-card px-3 py-2 text-[14px] text-ink shadow-sm">
      {message}
    </div>
  )
}
