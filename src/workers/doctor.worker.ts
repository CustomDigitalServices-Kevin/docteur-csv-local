import type { Request } from "./protocol";
import { createSession } from "./session";

const scope = self as unknown as DedicatedWorkerGlobalScope;
const handle = createSession((response) => {
  scope.postMessage(response);
});

scope.onmessage = ({ data }: MessageEvent<Request>) => {
  void handle(data);
};
