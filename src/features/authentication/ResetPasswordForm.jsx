import { useForm } from "react-hook-form";
import Button from "../../ui/Button";
import Form from "../../ui/Form";
import FormRow from "../../ui/FormRow";
import Input from "../../ui/Input";

import { useResetPassword } from "./useResetPassword";

function ResetPasswordForm({ userId, email, onCloseModal }) {
  const { register, handleSubmit, formState, getValues } = useForm();
  const { errors } = formState;

  const { resetPassword, isResetting } = useResetPassword();

  function onSubmit({ newPassword }) {
    resetPassword({ id: userId, newPassword }, { onSuccess: onCloseModal });
  }

  return (
    <Form type="modal" onSubmit={handleSubmit(onSubmit)}>
      <p>Set a new password for {email}</p>

      <FormRow
        label="New password (min 8 chars)"
        error={errors?.newPassword?.message}
      >
        <Input
          type="password"
          id="newPassword"
          autoComplete="new-password"
          disabled={isResetting}
          {...register("newPassword", {
            required: "This field is required",
            minLength: {
              value: 8,
              message: "Password needs a minimum of 8 characters",
            },
          })}
        />
      </FormRow>

      <FormRow
        label="Confirm password"
        error={errors?.newPasswordConfirm?.message}
      >
        <Input
          type="password"
          id="newPasswordConfirm"
          autoComplete="new-password"
          disabled={isResetting}
          {...register("newPasswordConfirm", {
            required: "This field is required",
            validate: (value) =>
              getValues().newPassword === value || "Passwords need to match",
          })}
        />
      </FormRow>

      <FormRow>
        <Button
          type="button"
          $variation="secondary"
          disabled={isResetting}
          onClick={onCloseModal}
        >
          Cancel
        </Button>
        <Button disabled={isResetting}>Reset password</Button>
      </FormRow>
    </Form>
  );
}

export default ResetPasswordForm;
