export function RememberDevice({ checked, onChange }: { checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <label className="flex items-start gap-2.5 text-[13px] text-muted">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-4 accent-(--brand)"
      />
      <span>
        <span className="font-medium text-ink">Remember this device</span>
        <br />
        Keeps the vault unlocked in this browser for 30 days. Only use it on a computer that is yours alone.
      </span>
    </label>
  )
}
