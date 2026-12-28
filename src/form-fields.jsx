import React, { useId } from "react";

export function emptyValidation() {
  return { formError: "", fieldErrors: {} };
}

export function focusFirstInvalid(container, fieldErrors) {
  if (!container || !fieldErrors) return;
  const firstKey = Object.keys(fieldErrors).find((k) => Boolean(fieldErrors[k]));
  if (!firstKey) return;
  requestAnimationFrame(() => {
    const el = container.querySelector(`[data-field="${firstKey}"]`);
    if (el && typeof el.focus === "function") el.focus();
  });
}

export function FieldGroup({ legend, className = "", children }) {
  return (
    <fieldset className={"fieldGroup" + (className ? " " + className : "")}>
      <legend>{legend}</legend>
      {children}
    </fieldset>
  );
}

export function FormField({
  label,
  hideLabel = false,
  fieldKey,
  required = false,
  hint = "",
  error = "",
  className = "",
  children,
}) {
  const baseId = useId();
  const inputId = `${baseId}-control`;
  const hintId = hint ? `${baseId}-hint` : "";
  const errorId = error ? `${baseId}-error` : "";
  const describedBy = [hintId, errorId].filter(Boolean).join(" ") || undefined;

  const controlProps = {
    id: inputId,
    "data-field": fieldKey || undefined,
    "aria-invalid": error ? "true" : undefined,
    "aria-describedby": describedBy,
    "aria-required": required ? "true" : undefined,
    required,
  };

  return (
    <div className={"formField" + (className ? " " + className : "")}>
      <label htmlFor={inputId} className={hideLabel ? "sr-only" : undefined}>
        {label}
        {required && (
          <>
            <span className="reqMark" aria-hidden="true">
              {" "}
              *
            </span>
            <span className="sr-only"> (required)</span>
          </>
        )}
      </label>
      {typeof children === "function" ? children(controlProps) : children}
      {hint && (
        <small id={hintId} className="fieldHint">
          {hint}
        </small>
      )}
      {error && (
        <small id={errorId} className="fieldError">
          {error}
        </small>
      )}
    </div>
  );
}
