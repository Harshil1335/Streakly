import { AppError } from "../utils/errors.js";
import { fail } from "../utils/apiResponse.js";

export const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof AppError) return fail(res, err.statusCode, err.message, err.code);
  if (err.status === 413) return fail(res, 413, "Request too large", "PAYLOAD_TOO_LARGE");
  if (err.status === 400 || ["CastError", "ValidationError"].includes(err.name)) {
    return fail(res, 400, "Invalid request", "VALIDATION_ERROR");
  }
  console.error("Request failed", err.name);
  return fail(res, 500, "Internal Server Error", "INTERNAL_SERVER_ERROR");
};
