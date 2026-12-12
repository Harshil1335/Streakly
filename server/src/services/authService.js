import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { User } from "../models/User.js";
import { env } from "../config/env.js";
import { conflict, unauthorized, notFound, badRequest } from "../utils/errors.js";

export const authService = {
  async registerUser({ name, email, password }) {
    try {
      return await User.create({ name, email, password: await bcrypt.hash(password, 10) });
    } catch (error) {
      if (error.code === 11000) throw conflict("Email is already registered", "EMAIL_EXISTS");
      throw error;
    }
  },

  async loginUser({ email, password }) {
    const user = await User.findOne({ email }).select("+password +tokenVersion");
    if (!user || !(await bcrypt.compare(password, user.password))) {
      throw unauthorized("Invalid credentials", "INVALID_CREDENTIALS");
    }
    const token = jwt.sign({ id: user.id, version: user.tokenVersion }, env.JWT_SECRET,
      { algorithm: "HS256", expiresIn: env.JWT_EXPIRES_IN });
    return { user: user.toJSON(), token };
  },

  async getCurrentUser(userId) {
    const user = await User.findById(userId);
    if (!user) throw notFound("User not found", "USER_NOT_FOUND");
    return user;
  },

  async updateProfile(userId, { name }) {
    const user = await User.findByIdAndUpdate(userId, { name }, {
      returnDocument: "after", runValidators: true,
    });
    if (!user) throw notFound("User not found", "USER_NOT_FOUND");
    return user;
  },

  async changePassword(userId, { currentPassword, newPassword }) {
    if (currentPassword === newPassword) {
      throw badRequest("New password must be different from current password", "SAME_PASSWORD");
    }
    const user = await User.findById(userId).select("+password");
    if (!user || !(await bcrypt.compare(currentPassword, user.password))) {
      throw unauthorized("Invalid current password", "INVALID_CREDENTIALS");
    }
    const result = await User.updateOne({ _id: userId, password: user.password }, {
      $set: { password: await bcrypt.hash(newPassword, 10) }, $inc: { tokenVersion: 1 },
    });
    if (!result.modifiedCount) throw unauthorized("Please sign in again");
  },
};
