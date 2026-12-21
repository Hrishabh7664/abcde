"use client";
import { useState, useRef } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  BRANCH_CODES,
  BRANCHES,
  branchNames,
  currentAcademicYearStart,
  emailSchemas,
  type Branch,
} from "@guild/shared/src/auth";
import Brand from "../../components/Brand";
export default function Landing({ domain }: { domain: string }) {
  const schemas = emailSchemas(domain);
  const [identity, setIdentity] = useState("");
  const [signup, setSignup] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState<Branch>();
  const [selectedYear, setSelectedYear] = useState<number>();
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const popup = useRef<HTMLDialogElement>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(z.object({ email: schemas.collegeEmailSchema })),
  });
  const info = schemas.parsedCollegeEmail.safeParse(identity).data;
  const branch = selectedBranch ?? info?.branch ?? "it";
  const years = Array.from(
    { length: BRANCHES[branch].duration },
    (_, i) => currentAcademicYearStart() - i,
  );
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    const data = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const result = (
        signup ? schemas.signupSchema : schemas.loginSchema
      ).safeParse({
        ...data,
        email: identity,
        ...(signup ? { admissionYear: Number(data.admissionYear) } : {}),
      });
      if (!result.success) {
        setError(result.error.issues[0].message);
        return;
      }
      const response = await fetch(
        "/api/auth/" + (signup ? "signup" : "login"),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(result.data),
        },
      );
      if (!response.ok) {
        setError(
          response.status === 429
            ? "Please try again in a minute."
            : "Check your details and try again.",
        );
        return;
      }
      if (signup) {
        setSignup(false);
        setError("Sign in with your college address and password to continue.");
      } else window.location.assign("/feed");
    } catch {
      setError("Unable to connect. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="landing" data-section="feed">
      <section className="poster">
        <Brand />
        <div>
          <p className="kicker">TSDCEM &nbsp; / &nbsp; Student space</p>
          <h1>
            After class,
            <br />
            <em>on campus.</em>
          </h1>
          <p className="tag">
            made for the students of tsdcem by the student of tsdcem 😉
          </p>
        </div>
        <svg aria-hidden viewBox="0 0 640 240" className="campus">
          <circle cx="465" cy="96" r="83" fill="var(--sun)" />
          <path fill="var(--hills)" d="M0 128Q100 55 237 137T640 88V240H0Z" />
          <g fill="var(--paper)" stroke="currentColor" strokeWidth="5">
            <path d="M75 240V120H538V240M220 240V87L316 31L410 87V240M205 94L316 22L425 94Z" />
            <circle cx="316" cy="65" r="13" />
            <path d="M316 55V65L324 69M281 240V177A35 35 0 0 1 351 177V240" />
          </g>
          <g fill="currentColor">
            {[98, 140, 182, 239, 370, 434, 474, 514].map((x) => (
              <path key={x} d={"M" + x + " 140h16v31h-16z m0 48h16v31h-16z"} />
            ))}
            {[37, 68, 554, 599, 629].map((x, i) => (
              <ellipse key={x} cx={x} cy={204} rx={22} ry={60 + (i % 2) * 40} />
            ))}
          </g>
        </svg>
      </section>
      <section className="entry">
        <div className="panel w-full">
          <p className="kicker">Student access</p>
          <h2>{!identity ? "Welcome" : signup ? "Join Guild" : "Sign in"}</h2>
          {!identity ? (
            <form
              noValidate
              onSubmit={handleSubmit(({ email }) => {
                setIdentity(email);
                const parsed = schemas.parsedCollegeEmail.parse(email);
                setSelectedBranch(parsed.branch);
                setSelectedYear(parsed.admissionYear);
                popup.current?.showModal();
              })}
            >
              <label>
                College email
                <input
                  {...register("email")}
                  type="email"
                  placeholder="Your TSDCEM email"
                  autoComplete="email"
                  aria-describedby="hint"
                />
              </label>
              <small id="hint">firstname.lastname_branch_year@{domain}</small>
              {errors.email && <p role="alert">{errors.email.message}</p>}
              <button className="primary">
                Continue <span>→</span>
              </button>
            </form>
          ) : (
            <form onSubmit={submit} key={String(signup)}>
              <button
                className="change"
                type="button"
                onClick={() => {
                  setIdentity("");
                  setError("");
                  setSignup(false);
                }}
              >
                ← Change email
              </button>
              {signup && info && (
                <>
                  <label>
                    Full name
                    <input name="fullName" required maxLength={120} />
                  </label>
                  <div className="pair">
                    <label>
                      Branch
                      <select
                        name="branch"
                        value={branch}
                        onChange={(e) => {
                          const next = e.target.value as Branch;
                          setSelectedBranch(next);
                          const allowed = Array.from(
                            { length: BRANCHES[next].duration },
                            (_, i) => currentAcademicYearStart() - i,
                          );
                          if (
                            !allowed.includes(
                              selectedYear ?? info.admissionYear,
                            )
                          )
                            setSelectedYear(allowed[0]);
                        }}
                      >
                        {BRANCH_CODES.map((code) => (
                          <option key={code} value={code}>
                            {branchNames[code]}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Admission year
                      <select
                        name="admissionYear"
                        value={selectedYear ?? info.admissionYear}
                        onChange={(e) =>
                          setSelectedYear(Number(e.target.value))
                        }
                      >
                        {years.map((year) => (
                          <option key={year}>{year}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                  <label>
                    Division
                    <input name="division" maxLength={4} required />
                  </label>
                </>
              )}
              <label className="password-field">
                Password
                <span className="password-control">
                  <input
                    name="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={signup ? "new-password" : "current-password"}
                    required
                    maxLength={256}
                  />
                  <button
                    className="password-toggle"
                    type="button"
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    onClick={() => setShowPassword((shown) => !shown)}
                  >
                    <svg aria-hidden viewBox="0 0 24 24" width="20" height="20">
                      <path
                        d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      />
                      <circle
                        cx="12"
                        cy="12"
                        r="3"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                      />
                      {!showPassword && (
                        <path
                          d="m4 4 16 16"
                          stroke="currentColor"
                          strokeWidth="2"
                        />
                      )}
                    </svg>
                  </button>
                </span>
              </label>
              {error && <p role="alert">{error}</p>}
              <button className="primary" disabled={busy}>
                {busy ? "Please wait…" : signup ? "Create account" : "Sign in"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSignup(!signup);
                  setError("");
                }}
              >
                {signup
                  ? "Already registered? Sign in"
                  : "New here? Create an account"}
              </button>
            </form>
          )}
        </div>
      </section>
      <dialog ref={popup} aria-labelledby="otp">
        <h2 id="otp">Use your password</h2>
        <p>One-time codes are disabled. No code was sent.</p>
        <button className="primary" onClick={() => popup.current?.close()}>
          Continue to password
        </button>
      </dialog>
    </main>
  );
}
