"use client";

import { cloneElement, useId, type ReactElement } from "react";

/** One labelled form control. Additional interactive helpers belong outside it. */
export function SrbEntryField({
  label,
  hint,
  error,
  required,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactElement<any>;
}) {
  const id = useId();
  const descriptionId = `${id}-description`;
  const description = error || hint;
  const previousDescription = children.props["aria-describedby"];
  const describedBy = [previousDescription, description ? descriptionId : null]
    .filter(Boolean)
    .join(" ") || undefined;

  return (
    <div className="block space-y-1 text-sm font-medium text-foreground">
      <label htmlFor={id} className="block">
        {label}
        {required && (
          <span aria-hidden="true" className="ml-0.5 text-destructive">*</span>
        )}
      </label>
      {cloneElement(children, {
        id,
        "aria-describedby": describedBy,
        "aria-required": required || undefined,
        "aria-invalid": error ? true : undefined,
      })}
      {description && (
        <span id={descriptionId} className={error
          ? "block text-xs font-normal text-destructive"
          : "block text-xs font-normal text-muted-foreground"}>
          {description}
        </span>
      )}
    </div>
  );
}
