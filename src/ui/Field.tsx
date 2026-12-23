import { useId, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";

type Common = { label: string; hint?: string; error?: string | undefined; name: string };
type Props = Common & (({ multiline: true } & TextareaHTMLAttributes<HTMLTextAreaElement>) | ({ multiline?: false } & InputHTMLAttributes<HTMLInputElement>));

export function Field({ label, hint, error, multiline, ...rest }: Props) {
  const id = useId();
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  const shared = { id, "aria-describedby": described, "aria-invalid": error ? true : undefined } as const;
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      {hint && <p id={`${id}-hint`} className="hint">{hint}</p>}
      {multiline ? <textarea {...shared} {...(rest as TextareaHTMLAttributes<HTMLTextAreaElement>)} /> : <input {...shared} {...(rest as InputHTMLAttributes<HTMLInputElement>)} />}
      {error && <p id={`${id}-error`} className="error">{error}</p>}
    </div>
  );
}

/** Reads a form, reports what is missing and puts the cursor in the first field that needs work. */
export function readForm(form: HTMLFormElement, required: Record<string, string>) {
  const data = Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v).trim()])) as Record<string, string>;
  const errors = Object.fromEntries(Object.entries(required).filter(([k]) => !data[k]));
  const first = Object.keys(required).find((k) => errors[k]);
  if (first) (form.elements.namedItem(first) as HTMLElement | null)?.focus();
  return { data, errors, ok: !first };
}
