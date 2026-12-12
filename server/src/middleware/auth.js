import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { unauthorized } from "../utils/errors.js";
import { asyncHandler } from "../utils/asyncHandler.js";

export const requireAuth = asyncHandler(async (req, res, next) => {
  const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
  if (!token) throw unauthorized("Missing or invalid authorization header");
  let claims;
  try {
    claims = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
  } catch {
    throw unauthorized("Invalid or expired token");
  }
  if (typeof claims.id !== "string" || !/^[a-f\d]{24}$/i.test(claims.id)
      || !Number.isInteger(claims.version)
      || !(await User.exists({ _id: claims.id, tokenVersion: claims.version }))) {
    throw unauthorized("Invalid or expired token");
  }
  req.user = { id: claims.id };
  next();
});
