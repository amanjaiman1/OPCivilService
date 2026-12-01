/*
 * Welcome and sign-in (src/app/(product)/(auth)/welcome and login, and the
 * frame in components/auth/auth-ui.tsx): the brand, a card, and the way in.
 *
 * Signing in is the shared controller's (lib/auth/controller.ts), with the
 * web's checks and its words for every error. Creating an account and
 * resetting a password open the web app, where their email links lead.
 */
import { forwardRef, useRef, useState, type ComponentRef, type ComponentType, type ReactNode } from "react";
import { Linking, Pressable, StyleSheet, TextInput, View } from "react-native";
import { ArrowRight, CircleCheck, Eye, EyeOff, HeartPulse, Info, Lock, LogIn, NotebookPen, Repeat, TriangleAlert, type LucideProps } from "lucide-react-native";
import { emailProblem } from "@/lib/auth-errors";
import { Button } from "~/components/Button";
import { TextField } from "~/components/Field";
import { Logo } from "~/components/Logo";
import { Material } from "~/components/Material";
import { Spinner } from "~/components/Spinner";
import { Text } from "~/components/Text";
import { clearGlass, panel } from "~/design/materials";
import { accentText, line, paper, rgb, wash } from "~/design/tokens";
import { useTheme } from "~/theme/ThemeProvider";
import { WEB_ORIGIN, useAuth } from "./AuthProvider";
import { FullScreen, StandaloneOverlays } from "./screens";

/** Opens a page of the web app in the browser. */
export function openOnWeb(path: string): void {
  if (WEB_ORIGIN) void Linking.openURL(`${WEB_ORIGIN}${path}`);
}

/** The brand above every auth screen: the mark in its tile, the name, the line. Max 26rem wide. */
export function AuthFrame({ children }: { children: ReactNode }) {
  const t = useTheme();
  return (
    <StandaloneOverlays>
      <FullScreen>
        <View style={styles.frame}>
          <View style={styles.brand} accessible accessibilityRole="header" accessibilityLabel="DoOrDie. Your UPSC preparation, documented">
            <Material spec={panel(t, "soft")} radius={20} style={styles.mark}>
              <Logo size={32} />
            </Material>
            <Text face="brand" size={25.6} weight={700} leading={1.5} trackingEm={-0.04} style={styles.mt16}>
              DoOrDie
            </Text>
            <Text size={12} leading={16 / 12} alpha={0.6} onCanvas style={styles.mt2}>
              Your UPSC preparation, documented
            </Text>
          </View>
          {children}
        </View>
      </FullScreen>
    </StandaloneOverlays>
  );
}

/** `rounded-[1.75rem] border border-line bg-card p-6 shadow-lift`, with the title and the line, and a footer under it. */
export function AuthCard({ title, subtitle, children, footer }: { title: string; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const t = useTheme();
  return (
    <>
      <Material spec={panel(t, "lift")} radius={28} style={styles.card}>
        <Text size={21.6} weight={600} leading={1.5} trackingEm={-0.03} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text size={14} leading={1.625} alpha={0.6} style={styles.mt4}>
            {subtitle}
          </Text>
        ) : null}
        <View style={styles.mt24}>{children}</View>
      </Material>
      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </>
  );
}

const MESSAGE_ICONS: Record<"error" | "info" | "success", ComponentType<LucideProps>> = { error: TriangleAlert, info: Info, success: CircleCheck };

/** `flex gap-2.5 rounded-xl border px-3.5 py-2.5 text-[0.8rem] leading-relaxed`, in the tone's colours. */
export function AuthMessage({ tone, children }: { tone: "error" | "info" | "success"; children: ReactNode }) {
  const t = useTheme();
  const Icon = MESSAGE_ICONS[tone];
  const box =
    tone === "error"
      ? { borderColor: rgb(t, "--danger", 0.3), backgroundColor: rgb(t, "--danger", 0.1) }
      : tone === "success"
        ? { borderColor: rgb(t, "--positive", 0.3), backgroundColor: rgb(t, "--positive", 0.1) }
        : { borderColor: line(t), backgroundColor: wash(t, 0.04) };
  const iconColour = tone === "error" ? rgb(t, "--danger") : tone === "success" ? rgb(t, "--positive") : accentText(t);
  return (
    <View accessibilityRole={tone === "error" ? "alert" : "summary"} accessibilityLiveRegion="polite" style={[styles.message, box]}>
      <Icon size={16} color={iconColour} strokeWidth={2} style={styles.mt2} />
      <View style={styles.flex}>
        {typeof children === "string" ? (
          <Text size={12.8} leading={1.625} alpha={tone === "info" ? 0.7 : 0.85}>
            {children}
          </Text>
        ) : (
          children
        )}
      </View>
    </View>
  );
}

/** A label (and something beside it), the control, and its error. */
function AuthField({ label, aside, error, children }: { label: string; aside?: ReactNode; error?: string | null; children: ReactNode }) {
  const t = useTheme();
  return (
    <View>
      <View style={styles.fieldHead}>
        <Text size={12.48} weight={600} leading={1.5} trackingEm={-0.02} alpha={0.6}>
          {label}
        </Text>
        {aside}
      </View>
      {children}
      {error ? (
        <Text size={11.52} leading={1.5} color={rgb(t, "--danger")} accessibilityRole="alert" style={styles.mt6}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

/** A password box with the show and hide button inside it: `absolute right-1.5 h-8 w-8 rounded-lg`, clear glass. */
const PasswordField = forwardRef<
  ComponentRef<typeof TextInput>,
  { value: string; onChangeText: (v: string) => void; invalid: boolean; onSubmitEditing: () => void }
>(function PasswordField({ value, onChangeText, invalid, onSubmitEditing }, ref) {
  const t = useTheme();
  const [visible, setVisible] = useState(false);
  return (
    <View>
      <TextField
        ref={ref}
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={!visible}
        autoComplete="current-password"
        textContentType="password"
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="••••••••"
        accessibilityLabel="Password"
        invalid={invalid}
        returnKeyType="go"
        onSubmitEditing={onSubmitEditing}
        textStyle={styles.passwordText}
      />
      <Pressable accessibilityRole="button" accessibilityLabel={visible ? "Hide password" : "Show password"} accessibilityState={{ selected: visible }} onPress={() => setVisible((v) => !v)} style={styles.reveal}>
        {({ pressed }) => (
          <Material spec={clearGlass(t, { lit: pressed })} radius={12} style={styles.revealButton}>
            {visible ? <EyeOff size={16} color={paper(t, 0.45)} strokeWidth={2} /> : <Eye size={16} color={paper(t, 0.45)} strokeWidth={2} />}
          </Material>
        )}
      </Pressable>
    </View>
  );
});

/** An accent link in a line of text: "Create an account", "Forgot password?". */
function InlineLink({ label, onPress, size, weight = 600 }: { label: string; onPress: () => void; size: number; weight?: 500 | 600 }) {
  const t = useTheme();
  return (
    <Text size={size} weight={weight} leading={1.5} color={accentText(t)} accessibilityRole="link" onPress={onPress} suppressHighlighting={false}>
      {label}
    </Text>
  );
}

const FEATURES: { icon: ComponentType<LucideProps>; title: string; body: string }[] = [
  { icon: NotebookPen, title: "Every study day, on the record", body: "Hours, subjects, topics, mood and the lessons of the day." },
  { icon: Repeat, title: "Revision that schedules itself", body: "Spaced repetition, a mistake notebook and mock analytics that talk to each other." },
  { icon: HeartPulse, title: "The person behind the preparation", body: "Sleep, habits, reflections and reviews, next to the numbers they affect." },
];

export function WelcomeScreen({ onSignIn, notice }: { onSignIn: () => void; notice?: { tone: "success" | "info"; text: string } | null }) {
  const t = useTheme();
  return (
    <AuthFrame>
      <View style={styles.gap20}>
        {notice ? <AuthMessage tone={notice.tone}>{notice.text}</AuthMessage> : null}
        <Material spec={panel(t, "lift")} radius={28} style={styles.card}>
          <Text size={24} weight={700} leading={1.25} trackingEm={-0.045} accessibilityRole="header">
            A personal operating system for the UPSC journey.
          </Text>
          <Text size={14} leading={1.625} alpha={0.55} style={styles.mt8}>
            Document every day of preparation, from day one to the final list.
          </Text>
          <View style={styles.features}>
            {FEATURES.map((f) => (
              <View key={f.title} style={styles.feature}>
                <View style={[styles.featureIcon, { backgroundColor: rgb(t, "--accent", 0.12) }]}>
                  <f.icon size={16} color={accentText(t)} strokeWidth={2} />
                </View>
                <View style={styles.flex}>
                  <Text size={14} weight={600} leading={20 / 14}>
                    {f.title}
                  </Text>
                  <Text size={12} leading={1.625} alpha={0.55}>
                    {f.body}
                  </Text>
                </View>
              </View>
            ))}
          </View>
          <View style={styles.welcomeActions}>
            {WEB_ORIGIN ? <Button size="lg" label="Create your account" iconAfter={ArrowRight} onPress={() => openOnWeb("/signup")} accessibilityRole="link" style={styles.stretch} /> : null}
            <Button size="lg" variant="ghost" label="I already have an account" onPress={onSignIn} style={styles.stretch} />
          </View>
        </Material>
        <View style={styles.private}>
          <Lock size={14} color={paper(t, 0.45, "canvas")} strokeWidth={2} />
          <Text size={12} leading={16 / 12} alpha={0.45} onCanvas>
            Your chronicle is private. No one else can see it.
          </Text>
        </View>
      </View>
    </AuthFrame>
  );
}

export function LoginScreen({ info: initialInfo }: { info?: string | null }) {
  const t = useTheme();
  const { signIn, resendConfirmation } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; code?: string } | null>(null);
  const [info, setInfo] = useState<string | null>(initialInfo ?? null);
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  async function submit() {
    const errors = { email: emailProblem(email) ?? undefined, password: password ? undefined : "Enter your password." };
    setFieldErrors(errors);
    if (errors.email || errors.password) return;
    setBusy(true);
    setError(null);
    const result = await signIn(email, password);
    setBusy(false);
    // On success the app's gate moves on into the account.
    if (result.error) setError({ text: result.error, code: result.code });
  }

  async function resend() {
    setBusy(true);
    const result = await resendConfirmation(email);
    setBusy(false);
    if (result.error) setError({ text: result.error });
    else {
      setError(null);
      setInfo(`A new confirmation link is on its way to ${email.trim()}.`);
    }
  }

  return (
    <AuthFrame>
      <AuthCard
        title="Welcome back"
        subtitle="Sign in to open your chronicle."
        footer={
          WEB_ORIGIN ? (
            <Text size={14} leading={20 / 14} alpha={0.55} onCanvas style={styles.centre}>
              New here? <InlineLink label="Create an account" size={14} onPress={() => openOnWeb("/signup")} />
            </Text>
          ) : null
        }
      >
        <View style={styles.form}>
          {info ? <AuthMessage tone="info">{info}</AuthMessage> : null}
          <AuthField label="Email" error={fieldErrors.email}>
            <TextField
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoComplete="email"
              textContentType="emailAddress"
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              placeholder="you@example.com"
              accessibilityLabel="Email"
              invalid={Boolean(fieldErrors.email)}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => passwordRef.current?.focus()}
            />
          </AuthField>
          <AuthField
            label="Password"
            error={fieldErrors.password}
            aside={WEB_ORIGIN ? <InlineLink label="Forgot password?" size={11.52} weight={500} onPress={() => openOnWeb("/forgot-password")} /> : undefined}
          >
            <PasswordField ref={passwordRef} value={password} onChangeText={setPassword} invalid={Boolean(fieldErrors.password)} onSubmitEditing={() => void submit()} />
          </AuthField>

          {error ? (
            <AuthMessage tone="error">
              <Text size={12.8} leading={1.625} alpha={0.85}>
                {error.text}
              </Text>
              {error.code === "email_not_confirmed" ? (
                <Text size={12.8} weight={600} leading={1.625} color={accentText(t)} accessibilityRole="button" onPress={() => void resend()} style={styles.mt4}>
                  Send the confirmation link again
                </Text>
              ) : null}
            </AuthMessage>
          ) : null}

          <Button
            size="lg"
            label={busy ? "Signing in…" : "Sign in"}
            icon={busy ? BusyIcon : LogIn}
            disabled={busy}
            accessibilityState={{ busy, disabled: busy }}
            onPress={() => void submit()}
            style={styles.stretch}
          />
        </View>
      </AuthCard>
    </AuthFrame>
  );
}

function BusyIcon({ color }: LucideProps) {
  return <Spinner size={16} color={typeof color === "string" ? color : "#ffffff"} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  stretch: { alignSelf: "stretch" },
  centre: { textAlign: "center" },
  mt2: { marginTop: 2 },
  mt4: { marginTop: 4 },
  mt6: { marginTop: 6 },
  mt8: { marginTop: 8 },
  mt16: { marginTop: 16 },
  mt24: { marginTop: 24 },
  gap20: { gap: 20 },
  frame: { width: "100%", maxWidth: 416 },
  brand: { alignItems: "center", marginBottom: 28 },
  mark: { width: 56, height: 56, alignItems: "center", justifyContent: "center" },
  card: { padding: 24 },
  footer: { marginTop: 20 },
  message: { flexDirection: "row", gap: 10, borderWidth: 1, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 },
  fieldHead: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: 8, marginBottom: 8 },
  passwordText: { paddingRight: 44 },
  reveal: { position: "absolute", right: 6, top: 0, bottom: 0, justifyContent: "center" },
  revealButton: { width: 32, height: 32, alignItems: "center", justifyContent: "center" },
  form: { gap: 16 },
  features: { marginTop: 24, gap: 16 },
  feature: { flexDirection: "row", gap: 12 },
  featureIcon: { width: 36, height: 36, borderRadius: 16, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  welcomeActions: { marginTop: 28, gap: 10 },
  private: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
});
