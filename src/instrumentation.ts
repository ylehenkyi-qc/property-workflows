import type { Instrumentation } from "next";
import { sendErrorAlert } from "@/lib/ops/error-alert";

// Next.js викликає на кожну необроблену помилку сервера (сторінка, маршрут API, Server Action, proxy).
export const onRequestError: Instrumentation.onRequestError = async (error, request, context) => {
  await sendErrorAlert(error, request, context);
};
