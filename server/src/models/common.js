import { Schema } from "mongoose";

export const reference = ref => ({ type: Schema.Types.ObjectId, ref, required: true });

export function modelSchema(fields, timestamps = false) {
  return new Schema(fields, {
    timestamps,
    toJSON: {
      flattenObjectIds: true,
      versionKey: false,
      transform(doc, result) {
        result.id = doc.id;
        delete result._id;
        delete result.password;
        delete result.tokenVersion;
        if (result.checkInDate) result.checkInDate += "T00:00:00.000Z";
        return result;
      },
    },
  });
}
