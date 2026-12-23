import { type Dispatch, type SetStateAction, useEffect, useRef, useState } from "react";
import Doctor from "../workers/doctor.worker?worker&inline";
import { changeSettings, defaultSettings, type ErrorCode, type Settings } from "../core/model";
import type { CsvRequest, Report, Request, Response, XlsxRequest } from "../workers/protocol";
import { downloadBlob } from "./download";

type Body<T> = T extends { id: number } ? Omit<T, "id"> : never;
export interface Failure {
  code: ErrorCode;
  details: string[];
}
interface View {
  busy: boolean;
  file: File | null;
  settings: Settings;
  report: Report | null;
  error: Failure | null;
  /** Name of the last downloaded copy, for the status message. */
  saved: string | null;
}

const initial: View = {
  busy: false,
  file: null,
  settings: defaultSettings,
  report: null,
  error: null,
  saved: null,
};

function receive(view: View, data: Response, busy: boolean, diagnosed: boolean): View {
  const ready = { ...view, busy };
  switch (data.type) {
    case "report":
      return { ...ready, report: data.report, error: null };
    case "irregular":
      return view.report
        ? { ...ready, report: { ...view.report, irregular: data.irregular } }
        : ready;
    case "download":
      return { ...ready, saved: data.name, error: null };
    case "error":
      return {
        ...ready,
        // A refused export leaves the diagnosis in place.
        report: diagnosed ? null : view.report,
        error: { code: data.code, details: data.details },
      };
  }
}

/** Start the worker for the life of the component and route its answers to the view. */
function useWorker(update: Dispatch<SetStateAction<View>>) {
  const worker = useRef<Worker | null>(null);
  const last = useRef(0);
  const lastDiagnosis = useRef(0);

  useEffect(() => {
    const current = new Doctor();
    worker.current = current;
    const fail = (error: unknown) => {
      console.error(error);
      update((old) => ({ ...old, busy: false, error: { code: "worker", details: [] } }));
    };
    current.onerror = fail;
    current.onmessageerror = fail;
    current.onmessage = ({ data }: MessageEvent<Response>) => {
      if (data.type === "download") downloadBlob(data.name, data.data);
      // Answers that precede the latest diagnosis describe settings that no longer apply.
      if (data.id < lastDiagnosis.current) return;
      const busy = data.id !== last.current;
      const diagnosed = data.id === lastDiagnosis.current;
      update((old) => receive(old, data, busy, diagnosed));
    };
    return () => {
      worker.current = null;
      current.terminate();
    };
  }, [update]);

  return (body: Body<Request>) => {
    last.current++;
    if (body.type === "open" || body.type === "diagnose") lastDiagnosis.current = last.current;
    worker.current?.postMessage({ ...body, id: last.current });
  };
}

export function useDoctor() {
  const [view, update] = useState<View>(initial);
  const post = useWorker(update);

  function send(body: Body<Request>, change: Partial<View>) {
    update((old) => ({ ...old, busy: true, saved: null, ...change }));
    post(body);
  }

  return {
    ...view,
    open: (file: File) => {
      const settings = defaultSettings;
      send({ type: "open", file, settings }, { file, settings, report: null, error: null });
    },
    change: (changes: Partial<Settings>) => {
      const settings = changeSettings(view.settings, changes);
      send({ type: "diagnose", settings }, { settings });
    },
    turn: (page: number) => {
      send({ type: "irregular", page }, {});
    },
    save: (output: CsvRequest | XlsxRequest, suffix: string) => {
      send({ type: "export", output, suffix }, { error: null });
    },
  };
}

export type Doctor = ReturnType<typeof useDoctor>;
