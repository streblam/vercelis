"use client";

import { useActionState, useState } from "react";
import { cancelBooking, type CancelState } from "./actions";

export function CancelForm({ code }: { code: string }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState<CancelState, FormData>(cancelBooking.bind(null, code), {});

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="text-sm font-medium text-red-700 hover:underline"
      >
        Atcelt rezervāciju
      </button>
    );
  }

  return (
    <form action={formAction} className="w-full space-y-3 rounded-lg border border-red-200 bg-red-50 p-4">
      <p className="text-sm text-red-900">
        Atceļot rezervāciju <span className="font-mono font-semibold">{code}</span>, visas tās biļetes tiks anulētas,
        vietas atbrīvotas un maksājums atgriezts. To nevar atsaukt.
      </p>
      <div>
        <label htmlFor="cancel-email" className="text-sm font-medium text-red-900">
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
          className="mt-1 block w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-base focus:border-red-600 focus:outline-2 focus:outline-red-600/30"
        />
        {state.error && (
          <p id="cancel-error" role="alert" className="mt-1 text-sm text-red-800">{state.error}</p>
        )}
      </div>
      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-red-700 px-4 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:bg-red-300"
        >
          {pending ? "Atceļ…" : `Atcelt rezervāciju ${code}`}
        </button>
        <button type="button" onClick={() => setOpen(false)} className="rounded-lg px-4 py-2 text-sm font-medium text-zinc-700 hover:bg-white">
          Paturēt rezervāciju
        </button>
      </div>
    </form>
  );
}
