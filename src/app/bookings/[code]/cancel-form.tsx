"use client";

import { useActionState, useState } from "react";
import { button, field } from "@/components/ui";
import { cancelBooking, type CancelState } from "./actions";

export function CancelForm({ code }: { code: string }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<CancelState, FormData>(cancelBooking.bind(null, code), {});

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`${button.ghost} -mr-3 text-danger hover:bg-danger-soft hover:text-danger`}
      >
        Atcelt rezervāciju
      </button>
    );
  }

  return (
    <form action={formAction} className="w-full space-y-4 rounded-2xl border border-danger/20 bg-danger-soft/60 p-5">
      <p className="text-sm text-ink-2">
        Atceļot rezervāciju <span className="font-mono font-semibold">{code}</span>, visas tās biļetes tiks anulētas,
        vietas atbrīvotas un maksājums atgriezts. To nevar atsaukt.
      </p>
      <div>
        <label htmlFor="cancel-email" className="text-sm font-medium text-ink-2">
          Apstiprini ar rezervācijas e-pastu
        </label>
        <input
          id="cancel-email"
          name="email"
          type="email"
          required
          autoComplete="email"
          aria-invalid={Boolean(state.error)}
          aria-describedby={state.error ? "cancel-error" : undefined}
          className={`${field} bg-card sm:max-w-sm`}
        />
        {state.error && (
          <p id="cancel-error" role="alert" className="mt-1.5 text-sm text-danger">{state.error}</p>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={pending}
          className={button.danger}
        >
          {pending ? "Atceļ…" : `Atcelt rezervāciju ${code}`}
        </button>
        <button type="button" onClick={() => setOpen(false)} className={`${button.ghost} h-10`}>
          Paturēt rezervāciju
        </button>
      </div>
    </form>
  );
}
