// Toast notification helpers.
import { toast } from "react-toastify";

export function toastSuccess(message, seconds) {
  toast.success(message, { autoClose: (seconds || 2.5) * 1000 });
}

export function toastInfo(message, seconds) {
  toast.info(message, { autoClose: (seconds || 2.5) * 1000 });
}

export function toastError(message, seconds) {
  toast.error(message, { autoClose: (seconds || 4) * 1000 });
}
