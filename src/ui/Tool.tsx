import { Columns } from "../components/Columns";
import { ExportPanel } from "../components/ExportPanel";
import { Prescription } from "../components/Prescription";
import { Preview } from "../components/Preview";
import { Reading } from "../components/Reading";
import { Upload } from "../components/Upload";
import { useLocale } from "../i18n/context";
import { fill } from "../i18n/fill";
import type { Messages } from "../i18n/messages";
import { type Failure, useDoctor } from "./useDoctor";
import "./tool.css";

function describe({ code, details }: Failure, t: Messages) {
  const named = Object.entries(t.encodings).find(([key]) => key === details[0])?.[1];
  const detail = code === "encoding" ? (named ?? "") : details.join(", ");
  return fill(t.errors[code], { detail });
}

/** Errors that another encoding or separator may solve. */
const readable: readonly Failure["code"][] = ["encoding", "binary", "cells", "empty"];

export function Tool() {
  const { t } = useLocale();
  const doctor = useDoctor();
  const { report, error, busy, saved, file } = doctor;
  return (
    <>
      <Upload doctor={doctor} />
      {error && (
        <p role="alert" className="warning" data-testid="error">
          {describe(error, t)}
        </p>
      )}
      {file && (report ?? (error && readable.includes(error.code))) && <Reading doctor={doctor} />}
      {report && (
        <>
          <Prescription doctor={doctor} report={report} />
          <Columns doctor={doctor} report={report} />
          <Preview report={report} />
          <ExportPanel doctor={doctor} report={report} />
        </>
      )}
      <div role="status" className="live" data-testid="status" data-busy={busy}>
        {busy && <span className="status working">{t.busy}</span>}
        {!busy && saved && <p className="saved">{fill(t.saved, { name: saved })}</p>}
      </div>
    </>
  );
}
