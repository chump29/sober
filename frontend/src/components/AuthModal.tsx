import { type JSX, type KeyboardEvent, useEffect, useState } from "react"

import {
  IconArrowLeft,
  IconCheck,
  IconExclamationCircle,
  IconLock,
  IconLogin,
  IconMail,
  IconUser,
  IconUserPlus,
  IconX
} from "@tabler/icons-react"

import {
  Anchor,
  Button,
  Group,
  Input,
  Modal,
  PasswordInput,
  PinInput,
  Stack,
  TextInput,
  type TextInputProps,
  Tooltip
} from "@mantine/core"
import { useField } from "@mantine/form"
import { showNotification } from "@mantine/notifications"

import { type Nullable } from "@postfmly/types"

import { default as dayjs } from "dayjs"
import { useSWRConfig } from "swr"
import { safeParse } from "valibot"

import { Endpoint, HttpMethod } from "../constants/endpoints.ts"
import { MAX_LEN_EMAIL, MAX_LEN_STR, MIN_LEN_STR, OTP_LEN } from "../constants/shared.ts"
import { AvatarType, Mode } from "../constants/ui.ts"
import { fetchClient } from "../services/fetchClient.ts"
import { defaultSubstance } from "../types/substances.ts"
import { useDisplayStoreActions } from "../utils/displayStore.ts"
import { handleError } from "../utils/errors.ts"
import { isDefined } from "../utils/helpers.ts"
import {
  BooleanSchema,
  EmailSchema,
  type FetchClientSettings,
  type Forgot,
  JWTSchema,
  type Login,
  NameSchema,
  OTPSchema,
  PassSchema,
  type Register,
  type Reset,
  type Substance,
  type User
} from "../utils/schemas.ts"
import { Logo } from "./Logo.tsx"

const inputStyles: TextInputProps["styles"] = {
  input: {
    background: "var(--bg-login-input)",
    borderColor: "var(--border-login-input)"
  }
}

const MODE_LABELS: Readonly<Record<Mode, string>> = {
  [Mode.Forgot]: "Send Code",
  [Mode.Login]: "Log In",
  [Mode.Register]: "Register",
  [Mode.Reset]: "Reset Password"
}

type TokenKey = Readonly<[string, string]>

interface AuthModalProps {
  fetchSubstances: (key: TokenKey) => Promise<Substance[]>
  fetchUser: (key: TokenKey) => Promise<Nullable<User>>
  isOpened: boolean
  onAuthenticated: (token: string) => void
  onClose: () => void
}

const AuthModal = ({ fetchSubstances, fetchUser, isOpened, onAuthenticated, onClose }: AuthModalProps): JSX.Element => {
  const [mode, setMode] = useState<Mode>(Mode.Login)

  const [loggingIn, setLoggingIn] = useState<boolean>(false)

  const { setSelectedSubstance } = useDisplayStoreActions()

  const { mutate: updateCache } = useSWRConfig()

  const nameField = useField<string>({
    initialValue: "",
    validateOnChange: true,
    validate: (s: string): Nullable<string> => {
      const n = s.trim()

      if (n.length === 0) {
        return "Name cannot be empty"
      }

      if (n.length > MAX_LEN_STR) {
        return `Name must be less than ${MAX_LEN_STR + 1} characters`
      }

      if (s !== n) {
        return "Name cannot start or end with spaces"
      }

      // * NOTE: validate() would log invalid keystrokes to console
      return safeParse(NameSchema, s).success ? null : "Invalid name"
    }
  })

  const emailField = useField<string>({
    initialValue: "",
    validateOnChange: true,
    validate: (s: string): Nullable<string> => {
      const e = s.trim()

      if (e.length === 0) {
        return "Email cannot be empty"
      }

      if (e.length > MAX_LEN_EMAIL) {
        return `Email must be less than ${MAX_LEN_EMAIL + 1} characters`
      }

      if (s !== e) {
        return "Email cannot start or end with spaces"
      }

      // * NOTE: validate() would log invalid keystrokes to console
      return safeParse(EmailSchema, s).success ? null : "Invalid email"
    }
  })

  const passField = useField<string>({
    initialValue: "",
    validateOnChange: true,
    validate: (s: string): Nullable<string> => {
      const p = s.trim()

      if (p.length < MIN_LEN_STR) {
        return `Password must be at least ${MIN_LEN_STR} characters`
      }

      if (p.length > MAX_LEN_STR) {
        return `Password must be less than ${MAX_LEN_STR + 1} characters`
      }

      if (s !== p) {
        return "Password cannot start or end with spaces"
      }

      // * NOTE: validate() would log invalid keystrokes to console
      return safeParse(PassSchema, s).success ? null : "Invalid password"
    }
  })

  const codeField = useField<string>({
    initialValue: "",
    validateOnChange: true,
    validate: (s: string): Nullable<string> => {
      const c = s.trim()

      if (c.length !== OTP_LEN) {
        return `Code must be ${OTP_LEN} digits`
      }

      return safeParse(OTPSchema, c).success ? null : "Invalid verification code"
    }
  })

  // biome-ignore lint/correctness/useExhaustiveDependencies: not needed
  useEffect((): void => {
    if (isOpened) {
      nameField.reset()
      emailField.reset()
      passField.reset()
      codeField.reset()

      nameField.validate().catch(handleError)
      emailField.validate().catch(handleError)
      passField.validate().catch(handleError)
      codeField.validate().catch(handleError)
    }
  }, [isOpened])

  const isLogin = mode === Mode.Login
  const isRegister = mode === Mode.Register
  const isForgot = mode === Mode.Forgot
  const isReset = mode === Mode.Reset

  const isEmailReady = emailField.error === null && isDefined(emailField.getValue().trim())
  const isPassReady = passField.error === null && isDefined(passField.getValue().trim())
  const isNameReady = nameField.error === null && isDefined(nameField.getValue().trim())
  const isCodeReady = codeField.error === null && codeField.getValue().trim().length === OTP_LEN

  const isSubmitDisabled =
    loggingIn ||
    (isLogin && !(isEmailReady && isPassReady)) ||
    (isRegister && !(isNameReady && isEmailReady && isPassReady)) ||
    (isForgot && !isEmailReady) ||
    (isReset && !(isEmailReady && isCodeReady && isPassReady))

  const switchMode = (newMode: Mode): void => {
    if (loggingIn) {
      return
    }

    passField.reset()
    passField.validate().catch(handleError)

    codeField.reset()
    codeField.validate().catch(handleError)

    setMode(newMode)
  }

  const handleClose = (): void => {
    if (loggingIn) {
      return
    }

    setMode(Mode.Login)

    if (isOpened) {
      onClose()
    }
  }

  const handleConfirm = async (): Promise<void> => {
    if (loggingIn || isSubmitDisabled) {
      return
    }

    setLoggingIn(true)

    const email = emailField.getValue().trim()

    const password = passField.getValue().trim()

    try {
      if (isLogin) {
        const data = await fetchClient(
          {
            body: { email, password } satisfies Login,
            endpoint: Endpoint.Login,
            method: HttpMethod.POST
          } satisfies FetchClientSettings,
          JWTSchema
        )

        if (data === null) {
          showNotification({
            color: "var(--accent-red)",
            icon: <IconExclamationCircle color="var(--text-primary)" size={20} />,
            message: "Invalid email or password.",
            title: "Login Failed"
          })

          return
        }

        const userKey: TokenKey = [Endpoint.User, data.access_token]
        const substancesKey: TokenKey = [Endpoint.Substances, data.access_token]
        const [loggedInUser, userSubstances] = await Promise.all([fetchUser(userKey), fetchSubstances(substancesKey)])
        await Promise.all([
          updateCache(userKey, loggedInUser, { revalidate: false }),
          updateCache(substancesKey, userSubstances, { revalidate: false })
        ])

        setSelectedSubstance(userSubstances[0] ?? defaultSubstance)

        setMode(Mode.Login)

        onAuthenticated(data.access_token)

        const greeting = isDefined(loggedInUser) ? `, ${loggedInUser.name}` : ""

        showNotification({
          color: "var(--accent-green)",
          icon: <IconLogin color="var(--text-primary)" size={20} />,
          message: `Welcome back${greeting}!`,
          title: "Logged In"
        })
      } else if (isRegister) {
        const name = nameField.getValue().trim()

        const data = await fetchClient(
          {
            body: { email, name, password } satisfies Register,
            endpoint: Endpoint.Register,
            method: HttpMethod.POST
          } satisfies FetchClientSettings,
          JWTSchema
        )

        if (data === null) {
          showNotification({
            color: "var(--accent-red)",
            icon: <IconExclamationCircle color="var(--text-primary)" size={20} />,
            message: "Could not create account.",
            title: "Registration Failed"
          })

          return
        }

        const userKey: TokenKey = [Endpoint.User, data.access_token]
        const substancesKey: TokenKey = [Endpoint.Substances, data.access_token]
        await Promise.all([
          updateCache(
            userKey,
            {
              avatarSeed: null,
              avatarType: AvatarType.Glass,
              email,
              name,
              seen: dayjs().utc().format(),
              user: data.access_token
            } satisfies User,
            {
              revalidate: false
            }
          ),
          updateCache(substancesKey, [] satisfies Substance[], { revalidate: false })
        ])

        setSelectedSubstance(defaultSubstance)

        setMode(Mode.Login)

        onAuthenticated(data.access_token)

        showNotification({
          color: "var(--accent-green)",
          icon: <IconCheck color="var(--text-primary)" size={20} />,
          message: `Welcome, ${name}!`,
          title: "Account Created"
        })
      } else if (isForgot) {
        const ok = await fetchClient(
          {
            body: { email } satisfies Forgot,
            endpoint: Endpoint.Forgot,
            method: HttpMethod.POST
          } satisfies FetchClientSettings,
          BooleanSchema
        )

        if (ok !== true) {
          showNotification({
            color: "var(--accent-red)",
            icon: <IconExclamationCircle color="var(--text-primary)" size={20} />,
            message: "Unable to send reset code. Please try again.",
            title: "Request Failed"
          })

          return
        }

        showNotification({
          color: "var(--accent-green)",
          icon: <IconCheck color="var(--text-primary)" size={20} />,
          message: `Code sent to ${email}.`,
          title: "Verification Code Sent"
        })

        switchMode(Mode.Reset)
      } else if (isReset) {
        const code = codeField.getValue().trim()

        const ok = await fetchClient(
          {
            body: { code, email, password } satisfies Reset,
            endpoint: Endpoint.Reset,
            method: HttpMethod.POST
          } satisfies FetchClientSettings,
          BooleanSchema
        )

        if (ok !== true) {
          showNotification({
            color: "var(--accent-red)",
            icon: <IconExclamationCircle color="var(--text-primary)" size={20} />,
            message: "Invalid verification code.",
            title: "Reset Failed"
          })

          return
        }

        showNotification({
          color: "var(--accent-green)",
          icon: <IconCheck color="var(--text-primary)" size={20} />,
          message: "Password updated. You can now log in.",
          title: "Password Reset"
        })

        switchMode(Mode.Login)
      }
    } catch (e: unknown) {
      handleError(e)
    } finally {
      setLoggingIn(false)
    }
  }

  const handleKeyDown = async (e: KeyboardEvent<HTMLInputElement>): Promise<void> => {
    if (e.key === "Enter" && !e.nativeEvent.isComposing && !isSubmitDisabled) {
      await handleConfirm()
    }
  }

  const label = MODE_LABELS[mode]

  return (
    <Modal closeOnClickOutside={!loggingIn} closeOnEscape={!loggingIn} onClose={handleClose} opened={isOpened}>
      <Stack align="center" gap="lg">
        <Logo />
        {isRegister && (
          <Tooltip label="Name">
            <TextInput
              {...nameField.getInputProps()}
              autoFocus={isRegister}
              data-autofocus={true}
              disabled={loggingIn}
              leftSection={<IconUser size={20} />}
              maxLength={MAX_LEN_STR}
              onKeyDown={handleKeyDown}
              placeholder="Enter name…"
              required={true}
              styles={inputStyles}
              w="100%"
            />
          </Tooltip>
        )}
        <Tooltip label="Email">
          <TextInput
            {...emailField.getInputProps()}
            autoComplete="email"
            autoFocus={!(isRegister || isReset)}
            data-autofocus={!(isRegister || isReset)}
            disabled={loggingIn || isReset}
            leftSection={<IconMail size={20} />}
            maxLength={MAX_LEN_EMAIL}
            onKeyDown={handleKeyDown}
            placeholder="Enter email…"
            required={true}
            styles={inputStyles}
            w="100%"
          />
        </Tooltip>
        {isReset && (
          <Stack align="center" gap="sm" w="100%">
            <PinInput
              {...codeField.getInputProps()}
              autoFocus={true}
              disabled={loggingIn}
              error={Boolean(codeField.error)}
              length={OTP_LEN}
              oneTimeCode={true}
              onKeyDown={handleKeyDown}
              type="number"
            />
            {typeof codeField.error === "string" && <Input.Error>{codeField.error}</Input.Error>}
          </Stack>
        )}
        {!isForgot && (
          <Tooltip label={isReset ? "New Password" : "Password"}>
            <PasswordInput
              {...passField.getInputProps()}
              autoComplete={isLogin ? "current-password" : "new-password"}
              disabled={loggingIn}
              leftSection={<IconLock size={20} />}
              maxLength={MAX_LEN_STR}
              onKeyDown={handleKeyDown}
              placeholder={isReset ? "Enter new password…" : "Enter password…"}
              required={true}
              styles={inputStyles}
              w="100%"
            />
          </Tooltip>
        )}
        <Group justify="space-between" w="90%">
          {isLogin ? (
            <>
              <Tooltip label="Forgot Password">
                <Anchor
                  c="var(--text-muted)"
                  component="button"
                  disabled={loggingIn}
                  fz="sm"
                  onClick={(): void => switchMode(Mode.Forgot)}
                  type="button">
                  Forgot Password?
                </Anchor>
              </Tooltip>
              <Tooltip label="Register">
                <Anchor
                  c="var(--text-muted)"
                  component="button"
                  disabled={loggingIn}
                  fz="sm"
                  onClick={(): void => switchMode(Mode.Register)}
                  type="button">
                  Register
                </Anchor>
              </Tooltip>
            </>
          ) : (
            <Tooltip label="Back">
              <Anchor
                c="var(--text-muted)"
                component="button"
                disabled={loggingIn}
                fz="sm"
                onClick={(): void => switchMode(Mode.Login)}
                type="button">
                <Group gap="xs">
                  <IconArrowLeft size={20} />
                  <span>Back to Login</span>
                </Group>
              </Anchor>
            </Tooltip>
          )}
        </Group>
        <Group justify="flex-end" w="100%">
          <Tooltip label="Cancel">
            <Button
              c="var(--text-primary)"
              disabled={loggingIn}
              leftSection={<IconX size={20} />}
              onClick={handleClose}
              style={{
                borderColor: "var(--border-default)"
              }}
              variant="outline">
              Cancel
            </Button>
          </Tooltip>
          <Tooltip label={label}>
            <Button
              bg="var(--gradient-primary)"
              c="var(--text-dark)"
              disabled={isSubmitDisabled}
              leftSection={isRegister ? <IconUserPlus size={20} /> : <IconLogin size={20} />}
              loading={loggingIn}
              onClick={handleConfirm}>
              {label}
            </Button>
          </Tooltip>
        </Group>
      </Stack>
    </Modal>
  )
}

export { AuthModal }
