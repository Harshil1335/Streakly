import { model } from "mongoose";
import { modelSchema } from "./common.js";
import { z } from "zod";

const schema = modelSchema({
  name: { type: String, required: true, trim: true, minlength: 2, maxlength: 50 },
  email: { type: String, required: true, lowercase: true, trim: true, unique: true,
    maxlength: 255, validate: value => z.string().email().safeParse(value).success },
  password: { type: String, required: true, select: false },
  profilePicture: { type: String, default: null },
  tokenVersion: { type: Number, default: 0, min: 0, select: false },
}, true);

export const User = model("User", schema);
