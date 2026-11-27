"use client";

/** A submit button that asks first. `name` and `value` say which button was pressed. */
export function ConfirmButton({
  message,
  className,
  name,
  value,
  children,
}: {
  message: string;
  className: string;
  name?: string;
  value?: string;
  children: React.ReactNode;
}) {
  return (
    <button
      type="submit"
      name={name}
      value={value}
      className={className}
      onClick={(event) => {
        if (!window.confirm(message)) event.preventDefault();
      }}
    >
      {children}
    </button>
  );
}
