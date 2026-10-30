/** Non-blocking advisory banner shown while the broker/worker answers 503. */
export default function StatusBanner({ message }: { message: string }) {
  return (
    <div
      role="status"
      className="border-b border-amber-300 bg-amber-100 px-4 py-2 text-center text-sm text-amber-900"
    >
      {message}
    </div>
  )
}
