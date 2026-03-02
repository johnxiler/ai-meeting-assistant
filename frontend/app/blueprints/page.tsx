"use client"

export default function Blueprints() {
  return (
    <div className="p-10 space-y-6">
      <h1 className="text-2xl font-bold">Automation Blueprints</h1>
      <p className="text-sm text-neutral-600">
        Draft and manage automation workflows discovered during meetings.
      </p>
      <div className="grid grid-cols-2 gap-2">
        {["Lead Qualification", "Meeting Follow-up", "CRM Sync", "Support Triage"].map((name) => (
          <div key={name} className="p-4 border rounded bg-white">
            <div className="text-sm font-medium">{name}</div>
            <div className="text-xs text-neutral-500 mt-1">
              Placeholder — integrate with your preferred workflow tool.
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
