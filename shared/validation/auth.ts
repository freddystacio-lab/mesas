import * as v from "valibot";
export const emailSchema = v.pipe(
  v.string(),
  v.trim(),
  v.toLowerCase(),
  v.email(),
  v.maxLength(254),
);
export const passwordSchema = v.pipe(v.string(), v.minLength(12), v.maxLength(128));
export const loginSchema = v.strictObject({
  email: emailSchema,
  password: v.pipe(v.string(), v.minLength(1), v.maxLength(128)),
});
export const changePasswordSchema = v.pipe(
  v.strictObject({
    currentPassword: v.pipe(v.string(), v.minLength(1), v.maxLength(128)),
    newPassword: passwordSchema,
  }),
  v.check((body) => body.currentPassword.normalize("NFKC") !== body.newPassword.normalize("NFKC")),
);
