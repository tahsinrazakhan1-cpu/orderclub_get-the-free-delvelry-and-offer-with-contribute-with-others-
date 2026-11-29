const STEPS = [
  { key: "open", label: "Open", hint: "Members are adding items" },
  { key: "locked", label: "Locked", hint: "Cart frozen & shares split" },
  { key: "ordered", label: "Ordered", hint: "Leader placed the order" },
  { key: "delivered", label: "Delivered", hint: "Ready for pickup" },
];

// Display-only vertical dotted timeline computed from the current group status
export default function StatusStepper({ status }) {
  const activeIndex = Math.max(
    STEPS.findIndex((s) => s.key === status),
    0
  );

  return (
    <div className="stepper" aria-label={`Order progress: ${status}`}>
      {STEPS.map((step, index) => {
        const isDone = index < activeIndex;
        const isCurrent = index === activeIndex;

        return (
          <div
            key={step.key}
            className={`stepper-item ${isDone ? "step-done" : ""} ${
              isCurrent ? "step-current" : ""
            }`}
          >
            <div className="stepper-track">
              <span className="stepper-dot" />
              {index < STEPS.length - 1 && <span className="stepper-line" />}
            </div>
            <div className="stepper-content">
              <span className="stepper-label">{step.label}</span>
              <span className="stepper-hint">{step.hint}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
