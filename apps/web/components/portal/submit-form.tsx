"use client";

import {
  isValidPosition,
  moveSubmissionRules,
  moveSubmissionSchema,
  PLAYER_CLASSES,
  PLAYER_SUBMITTER_ROLES,
  PORTAL_SPORT_SLUGS,
  POSITIONS_BY_SPORT,
  SUBMISSION_MOVE_LABELS,
  SUBMISSION_MOVES,
  SUBMITTER_ROLE_LABELS,
  type SubmissionMove,
  submitterSchema,
} from "@redshirt-sports/db/portal";
import { Button } from "@redshirt-sports/ui/components/button";
import { Checkbox } from "@redshirt-sports/ui/components/checkbox";
import { DatePicker } from "@redshirt-sports/ui/components/date-time-picker";
import {
  Form,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@redshirt-sports/ui/components/form";
import { Input } from "@redshirt-sports/ui/components/input";
import {
  ChoiceCard,
  RadioGroup,
} from "@redshirt-sports/ui/components/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@redshirt-sports/ui/components/select";
import { Textarea } from "@redshirt-sports/ui/components/textarea";
import { cn, whenSelected } from "@redshirt-sports/ui/lib/utils";
import {
  ArrowLeft,
  ArrowRight,
  CheckIcon,
  CircleHelp,
  DoorOpen,
  Handshake,
  Megaphone,
  Undo2,
} from "lucide-react";
import {
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
} from "react";
import { type Path, useForm, useFormContext } from "react-hook-form";

import { submitPortalMove } from "@/actions/submit-portal-move";
import {
  CollegePicker,
  HighSchoolPicker,
} from "@/components/portal/submit-pickers";
import { portalSportLabel } from "@/components/portal/wire-format";
import {
  EMPTY_MOVE_FORM,
  type MoveFormValues,
  SUBMIT_STEPS,
  type SubmitField,
  type SubmitState,
} from "@/lib/portal-submit";

const MOVE_DETAILS: Record<
  (typeof SUBMISSION_MOVES)[number],
  { icon: ReactNode; description: string }
> = {
  entered: {
    icon: <DoorOpen />,
    description: "They're officially in the portal.",
  },
  announced: {
    icon: <Megaphone />,
    description: "They've said they'll enter once the window opens.",
  },
  committed: {
    icon: <Handshake />,
    description: "They picked their next school.",
  },
  withdrew: {
    icon: <Undo2 />,
    description: "They're staying put after entering.",
  },
  other: {
    icon: <CircleHelp />,
    description: "A visit, an offer, or a correction.",
  },
};

const DATE_LABELS: Partial<Record<string, string>> = {
  entered: "Date they entered",
  announced: "Date they announced",
  committed: "Date they committed",
  withdrew: "Date they withdrew",
};

/** Heights a college player could be, as the "Height" choices. */
const HEIGHTS = Array.from({ length: 31 }, (_, index) => {
  const inches = 58 + index;
  return {
    value: String(inches),
    label: `${Math.floor(inches / 12)}′ ${inches % 12}″`,
  };
});

const ELIGIBILITY = ["1", "2", "3", "4", "5"].map((years) => ({
  value: years,
  label: `${years} ${years === "1" ? "year" : "years"}`,
}));

/** A calendar day as people read it: "Dec 1, 2026". */
const longDay = (day: string) =>
  new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(new Date(`${day}T00:00:00Z`));

const today = () => {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60_000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
};

/**
 * Every problem with the form as it stands, one message per field: the
 * schema the server runs, plus the rules that span fields (which the schema
 * skips while other fields are still blank).
 */
function formIssues(values: MoveFormValues) {
  const parsed = [
    ...(moveSubmissionSchema.safeParse({ ...values, v: 3, type: "move" }).error
      ?.issues ?? []),
    ...(submitterSchema.safeParse(values).error?.issues ?? []),
  ].map((issue) => [issue.path[0] as SubmitField, issue.message] as const);
  const rules = moveSubmissionRules({ ...values, v: 3 }).map(
    (issue) => [issue.path as SubmitField, issue.message] as const,
  );
  // Reversed, so a field's first message is the one the map keeps.
  return new Map([...parsed, ...rules].reverse());
}

/** The form field a message for `field` shows on: a picker's id and name share one. */
function formField(field: SubmitField): Path<MoveFormValues> {
  if (field === "currentSchoolId") return "currentSchool";
  if (field === "destinationSchoolId") return "destinationSchool";
  if (field === "highSchoolId") return "highSchool";
  return field as Path<MoveFormValues>;
}

const stepOf = (field: SubmitField) =>
  SUBMIT_STEPS.findIndex((step) => step.fields.includes(field));

function Optional() {
  return <span className="text-muted-foreground font-normal">(optional)</span>;
}

/** A text field wired to the form: label, control, hint, message. */
function TextField({
  name,
  label,
  optional = false,
  hint,
  className,
  ...inputProps
}: {
  name: Path<MoveFormValues>;
  label: string;
  optional?: boolean;
  hint?: ReactNode;
  className?: string;
} & Omit<
  React.ComponentProps<typeof Input>,
  "name" | "value" | "onChange" | "defaultValue"
>) {
  const { control } = useFormContext<MoveFormValues>();
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem className={className}>
          <FormLabel>
            {label}
            {optional ? <Optional /> : null}
          </FormLabel>
          <Input
            {...inputProps}
            name={field.name}
            ref={field.ref}
            value={field.value as string}
            onChange={(event) => field.onChange(event.target.value)}
            onBlur={field.onBlur}
          />
          {hint ? <FormDescription>{hint}</FormDescription> : null}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** An optional dropdown wired to the form. */
function SelectField({
  name,
  label,
  placeholder,
  options,
}: {
  name: Path<MoveFormValues>;
  label: string;
  placeholder: string;
  options: readonly { value: string; label: string }[];
}) {
  const { control } = useFormContext<MoveFormValues>();
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>
            {label}
            <Optional />
          </FormLabel>
          <Select
            items={[...options]}
            value={(field.value as string) || null}
            onValueChange={whenSelected(field.onChange)}
            placeholder={placeholder}
          >
            <SelectTrigger className="w-full" onBlur={field.onBlur}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** One "pick one" question as cards. */
function ChoiceField({
  name,
  label,
  options,
  columns = "sm:grid-cols-2",
}: {
  name: Path<MoveFormValues>;
  label: string;
  options: readonly {
    value: string;
    label: string;
    description?: string;
    icon?: ReactNode;
  }[];
  columns?: string;
}) {
  const { control } = useFormContext<MoveFormValues>();
  return (
    <FormField
      control={control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <RadioGroup
            value={(field.value as string) || null}
            onValueChange={whenSelected((value: string) =>
              field.onChange(value),
            )}
            className={cn("grid-cols-1", columns)}
          >
            {options.map((option) => (
              <ChoiceCard key={option.value} {...option} />
            ))}
          </RadioGroup>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/**
 * A control we draw ourselves (date, school) and its message. A school
 * picker labels itself; the date passes an optional field's label.
 */
function CustomField({
  name,
  label,
  children,
}: {
  name: Path<MoveFormValues>;
  label?: string;
  children: (props: { invalid: boolean; describedBy?: string }) => ReactNode;
}) {
  const id = useId();
  const { getFieldState, formState } = useFormContext<MoveFormValues>();
  const error = getFieldState(name, formState).error?.message;
  return (
    <div className="grid gap-2">
      {label ? (
        <span className="text-sm leading-none font-medium">
          {label} <Optional />
        </span>
      ) : null}
      {children({
        invalid: Boolean(error),
        describedBy: error ? `${id}-error` : undefined,
      })}
      {error ? (
        <p id={`${id}-error`} className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}

function Stepper({
  current,
  reached,
  onPick,
}: {
  current: number;
  reached: number;
  onPick: (index: number) => void;
}) {
  const step = SUBMIT_STEPS[current]!;
  return (
    <nav aria-label="Form steps" className="flex flex-col gap-3">
      {/* Small screens: where you are, and how far is left. */}
      <div className="flex items-center justify-between text-sm md:hidden">
        <span className="font-medium">{step.title}</span>
        <span className="text-muted-foreground">
          Step {current + 1} of {SUBMIT_STEPS.length}
        </span>
      </div>
      <div className="bg-muted h-1.5 overflow-hidden rounded-full md:hidden">
        <div
          className="bg-primary h-full rounded-full transition-[width]"
          style={{ width: `${((current + 1) / SUBMIT_STEPS.length) * 100}%` }}
        />
      </div>
      <ol className="hidden items-start gap-2 md:flex">
        {SUBMIT_STEPS.map((item, index) => {
          const done = index < current;
          const open = index <= reached && index !== current;
          return (
            <li key={item.id} className="flex min-w-0 flex-1 flex-col gap-2">
              <div
                className={cn(
                  "h-1 rounded-full",
                  index <= current ? "bg-primary" : "bg-muted",
                )}
              />
              <button
                type="button"
                disabled={!open}
                aria-current={index === current ? "step" : undefined}
                onClick={() => onPick(index)}
                className="flex min-w-0 items-start gap-2 rounded-md text-start outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-default enabled:hover:opacity-80"
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
                    index === current &&
                      "border-primary bg-primary text-primary-foreground",
                    done && "border-primary text-primary",
                  )}
                >
                  {done ? (
                    <CheckIcon className="size-3.5" aria-hidden />
                  ) : (
                    index + 1
                  )}
                </span>
                <span className="flex min-w-0 flex-col">
                  <span
                    className={cn(
                      "truncate text-sm font-medium",
                      index > current && "text-muted-foreground",
                    )}
                  >
                    {item.title}
                  </span>
                  <span className="text-muted-foreground hidden truncate text-xs lg:block">
                    {item.description}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function ReviewRow({ label, value }: { label: string; value: ReactNode }) {
  if (!value) return null;
  return (
    <div className="grid grid-cols-[9rem_1fr] gap-3 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{value}</dd>
    </div>
  );
}

function Review({
  values,
  onEdit,
}: {
  values: MoveFormValues;
  onEdit: (index: number) => void;
}) {
  const position = POSITIONS_BY_SPORT[values.sportSlug]?.find(
    (item) => item.code === values.position,
  );
  const height = HEIGHTS.find((item) => item.value === values.heightIn);
  const eligibility = ELIGIBILITY.find(
    (item) => item.value === values.eligibilityYears,
  );
  const classLabel = PLAYER_CLASSES.find(
    (item) => item.code === values.classYear,
  )?.label;
  const sections: { step: number; rows: [string, ReactNode][] }[] = [
    {
      step: 0,
      rows: [
        [
          "What happened",
          SUBMISSION_MOVE_LABELS[values.move as SubmissionMove],
        ],
        ["Sport", portalSportLabel(values.sportSlug)],
        ["Date", values.happenedOn && longDay(values.happenedOn)],
      ],
    },
    {
      step: 1,
      rows: [
        [
          "Name",
          [values.playerFirstName, values.playerLastName, values.playerSuffix]
            .filter(Boolean)
            .join(" "),
        ],
        ["Position", position?.label],
        ["Class", classLabel],
        ["Eligibility left", eligibility?.label],
        ["Grad transfer", values.isGradTransfer ? "Yes" : ""],
        ["Height", height?.label],
        ["Weight", values.weightLb ? `${values.weightLb} lb` : ""],
        ["Number", values.jerseyNumber ? `#${values.jerseyNumber}` : ""],
        ["ESPN profile", values.espnUrl],
      ],
    },
    {
      step: 2,
      rows: [
        ["Current school", values.currentSchool],
        ["New school", values.destinationSchool],
        ["High school", values.highSchool],
        [
          "Hometown",
          [values.hometownCity, values.hometownState]
            .filter(Boolean)
            .join(", "),
        ],
        ["HS class", values.hsGradYear],
      ],
    },
    {
      step: 3,
      rows: [
        ["Link", values.link],
        ["Film", values.filmUrl],
        ["Note", values.note],
      ],
    },
    {
      step: 4,
      rows: [
        [
          "You are",
          SUBMITTER_ROLE_LABELS[
            values.submitterRole as keyof typeof SUBMITTER_ROLE_LABELS
          ],
        ],
        ["Name", values.submitterName],
        ["Email", values.submitterEmail],
      ],
    },
  ];
  return (
    <div className="flex flex-col gap-4">
      {sections.map((section) => (
        <section
          key={section.step}
          className="bg-card rounded-lg border p-4"
          aria-labelledby={`review-${section.step}`}
        >
          <div className="mb-1 flex items-center justify-between gap-3">
            <h3 id={`review-${section.step}`} className="font-semibold">
              {SUBMIT_STEPS[section.step]!.title}
            </h3>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => onEdit(section.step)}
              aria-label={`Edit ${SUBMIT_STEPS[section.step]!.title.toLowerCase()}`}
            >
              Edit
            </Button>
          </div>
          {section.rows.some(([, value]) => value) ? (
            <dl className="divide-y">
              {section.rows.map(([label, value]) => (
                <ReviewRow key={label} label={label} value={value} />
              ))}
            </dl>
          ) : (
            <p className="text-muted-foreground text-sm">Nothing added.</p>
          )}
        </section>
      ))}
    </div>
  );
}

/**
 * The public "report a move" form, a step at a time. Each step is checked
 * with the same schema the server action runs before moving on, and the
 * action checks everything again: nothing here is trusted.
 */
export function SubmitForm() {
  const form = useForm<MoveFormValues>({ defaultValues: EMPTY_MOVE_FORM });
  const [current, setCurrent] = useState(0);
  const [reached, setReached] = useState(0);
  const [result, setResult] = useState<SubmitState | null>(null);
  const [pending, startTransition] = useTransition();
  const heading = useRef<HTMLHeadingElement>(null);
  const status = useRef<HTMLParagraphElement>(null);
  const moved = useRef(false);
  // Today's date, once in the browser: the page is prerendered, so it can't
  // be read while rendering. The server refuses a future date regardless.
  const [maxDay, setMaxDay] = useState<string>();
  useEffect(() => setMaxDay(today()), []);
  const values = form.watch();
  const step = SUBMIT_STEPS[current]!;
  const positions = POSITIONS_BY_SPORT[values.sportSlug] ?? [];
  const isLast = current === SUBMIT_STEPS.length - 1;
  const showDestination =
    values.move === "committed" || values.move === "other";

  // A new step's heading takes focus, so a screen reader hears where it is.
  useEffect(() => {
    if (moved.current) heading.current?.focus();
  }, [current]);

  useEffect(() => {
    if (result) status.current?.focus();
  }, [result]);

  // Fixing a field clears its message; the rest wait for the next check.
  useEffect(() => {
    const watcher = form.watch((_, { name, type }) => {
      if (name && type === "change") form.clearErrors(name);
    });
    return () => watcher.unsubscribe();
  }, [form]);

  // A position belongs to a sport; a school to leave for only some moves.
  useEffect(() => {
    const position = form.getValues("position");
    if (position && !isValidPosition(values.sportSlug, position)) {
      form.setValue("position", "");
    }
  }, [values.sportSlug, form]);
  useEffect(() => {
    if (!showDestination) {
      form.setValue("destinationSchoolId", "");
      form.setValue("destinationSchool", "");
    }
  }, [showDestination, form]);

  const goTo = (index: number) => {
    moved.current = true;
    setCurrent(index);
    setReached((most) => Math.max(most, index));
  };

  /** Show this step's problems; true when it has none. */
  const check = (index: number) => {
    const fields = SUBMIT_STEPS[index]!.fields;
    const issues = formIssues(form.getValues());
    form.clearErrors(fields.map(formField));
    let ok = true;
    for (const field of fields) {
      const message = issues.get(field);
      if (!message) continue;
      if (ok) form.setFocus(formField(field));
      form.setError(formField(field), { message });
      ok = false;
    }
    return ok;
  };

  const next = () => {
    if (check(current)) goTo(current + 1);
  };

  const send = () => {
    const firstBad = SUBMIT_STEPS.findIndex((_, index) => !check(index));
    // The review step has no fields, so a gap is always on an earlier step.
    if (firstBad !== -1) {
      goTo(firstBad);
      return;
    }
    startTransition(async () => {
      const response = await submitPortalMove(form.getValues());
      setResult(response);
      if (response.status !== "error" || !response.errors) return;
      const fields = Object.keys(response.errors) as SubmitField[];
      for (const field of fields) {
        form.setError(formField(field), { message: response.errors[field] });
      }
      // Every field the action names belongs to a step.
      goTo(Math.min(...fields.map(stepOf)));
    });
  };

  if (result?.status === "sent") {
    return (
      <p
        ref={status}
        tabIndex={-1}
        role="status"
        className="bg-card rounded-xl border p-5 text-sm font-medium outline-none"
      >
        {result.message}
      </p>
    );
  }

  return (
    <Form {...form}>
      <form
        noValidate
        className="flex flex-col gap-8"
        onSubmit={(event) => {
          event.preventDefault();
          if (isLast) send();
          else next();
        }}
      >
        <Stepper current={current} reached={reached} onPick={goTo} />

        {result?.status === "error" ? (
          <p
            ref={status}
            tabIndex={-1}
            role="alert"
            className="border-destructive/40 bg-destructive/10 rounded-md border p-3 text-sm outline-none"
          >
            {result.message}
          </p>
        ) : null}

        <section
          aria-labelledby="submit-step-heading"
          className="flex flex-col gap-6"
        >
          <div className="flex flex-col gap-1">
            <h2
              id="submit-step-heading"
              ref={heading}
              tabIndex={-1}
              className="font-display text-2xl font-extrabold outline-none"
            >
              {step.title}
            </h2>
            <p className="text-muted-foreground text-sm">
              {
                {
                  move: "Tell us what happened and when.",
                  player:
                    "Everything you can tell us here saves an editor looking it up.",
                  schools:
                    "Search our lists. If a school isn't there, type its name and pick “Not listed”.",
                  proof:
                    "A post or announcement lets an editor confirm it quickly.",
                  you: "So an editor can follow up. We never publish this.",
                  review: "Check it over, then send it to the editors.",
                }[step.id]
              }
            </p>
          </div>

          {step.id === "move" ? (
            <>
              <ChoiceField
                name="move"
                label="What happened?"
                options={SUBMISSION_MOVES.map((move) => ({
                  value: move,
                  label: SUBMISSION_MOVE_LABELS[move],
                  ...MOVE_DETAILS[move],
                }))}
              />
              <ChoiceField
                name="sportSlug"
                label="Sport"
                options={PORTAL_SPORT_SLUGS.map((slug) => ({
                  value: slug,
                  label: portalSportLabel(slug),
                }))}
              />
              <CustomField
                name="happenedOn"
                label={DATE_LABELS[values.move] ?? "Date"}
              >
                {({ invalid, describedBy }) => (
                  <FormField
                    control={form.control}
                    name="happenedOn"
                    render={({ field }) => (
                      <DatePicker
                        value={field.value || null}
                        onChange={(day) => field.onChange(day ?? "")}
                        label={DATE_LABELS[values.move] ?? "Date"}
                        max={maxDay}
                        triggerProps={{
                          "aria-invalid": invalid || undefined,
                          "aria-describedby": describedBy,
                        }}
                      />
                    )}
                  />
                )}
              </CustomField>
            </>
          ) : null}

          {step.id === "player" ? (
            <>
              <div className="grid gap-4 sm:grid-cols-[1fr_1fr_8rem]">
                <TextField
                  name="playerFirstName"
                  label="First name"
                  autoComplete="off"
                  maxLength={80}
                />
                <TextField
                  name="playerLastName"
                  label="Last name"
                  autoComplete="off"
                  maxLength={80}
                />
                <TextField
                  name="playerSuffix"
                  label="Suffix"
                  optional
                  placeholder="Jr."
                  maxLength={10}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <SelectField
                  name="position"
                  label="Position"
                  placeholder="Pick a position"
                  options={positions.map((item) => ({
                    value: item.code,
                    label: `${item.label} (${item.code})`,
                  }))}
                />
                <SelectField
                  name="classYear"
                  label="Class"
                  placeholder="Pick a class"
                  options={PLAYER_CLASSES.map((item) => ({
                    value: item.code,
                    label: item.label,
                  }))}
                />
                <SelectField
                  name="eligibilityYears"
                  label="Eligibility left"
                  placeholder="Years left"
                  options={ELIGIBILITY}
                />
                <FormField
                  control={form.control}
                  name="isGradTransfer"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-center gap-2 self-end pb-2">
                      <Checkbox
                        checked={field.value}
                        onCheckedChange={(checked) =>
                          field.onChange(checked === true)
                        }
                      />
                      <FormLabel>Graduate transfer</FormLabel>
                    </FormItem>
                  )}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-3">
                <SelectField
                  name="heightIn"
                  label="Height"
                  placeholder="Pick a height"
                  options={HEIGHTS}
                />
                <TextField
                  name="weightLb"
                  label="Weight (lb)"
                  optional
                  inputMode="numeric"
                  maxLength={3}
                />
                <TextField
                  name="jerseyNumber"
                  label="Jersey number"
                  optional
                  inputMode="numeric"
                  maxLength={2}
                />
              </div>
              <TextField
                name="espnUrl"
                label="ESPN profile link"
                optional
                type="url"
                inputMode="url"
                placeholder="https://www.espn.com/college-football/player/_/id/…"
                maxLength={300}
                hint="The player's page on ESPN. It helps us match them up."
              />
            </>
          ) : null}

          {step.id === "schools" ? (
            <>
              <CustomField name="currentSchool">
                {(props) => (
                  <CollegePicker
                    label="Current school"
                    value={{
                      id: values.currentSchoolId,
                      name: values.currentSchool,
                    }}
                    onChange={(school) => {
                      form.setValue("currentSchoolId", school.id);
                      form.setValue("currentSchool", school.name);
                      form.clearErrors("currentSchool");
                    }}
                    {...props}
                  />
                )}
              </CustomField>
              {showDestination ? (
                <CustomField name="destinationSchool">
                  {(props) => (
                    <CollegePicker
                      label={
                        values.move === "committed"
                          ? "New school"
                          : "New school (optional)"
                      }
                      optional
                      value={{
                        id: values.destinationSchoolId,
                        name: values.destinationSchool,
                      }}
                      onChange={(school) => {
                        form.setValue("destinationSchoolId", school.id);
                        form.setValue("destinationSchool", school.name);
                        form.clearErrors("destinationSchool");
                      }}
                      {...props}
                    />
                  )}
                </CustomField>
              ) : null}
              <CustomField name="highSchool">
                {(props) => (
                  <HighSchoolPicker
                    value={{ id: values.highSchoolId, name: values.highSchool }}
                    onChange={(school, picked) => {
                      form.setValue("highSchoolId", school.id);
                      form.setValue("highSchool", school.name);
                      form.clearErrors("highSchool");
                      // A picked school fills the hometown only where it's blank.
                      const hometown = [
                        ["hometownCity", picked?.city],
                        ["hometownState", picked?.state],
                      ] as const;
                      for (const [field, value] of hometown) {
                        if (value && !form.getValues(field).trim()) {
                          form.setValue(field, value);
                        }
                      }
                    }}
                    {...props}
                  />
                )}
              </CustomField>
              <div className="grid gap-4 sm:grid-cols-[1fr_6rem_8rem]">
                <TextField
                  name="hometownCity"
                  label="Hometown"
                  optional
                  maxLength={80}
                />
                <TextField
                  name="hometownState"
                  label="State"
                  optional
                  placeholder="NV"
                  maxLength={40}
                />
                <TextField
                  name="hsGradYear"
                  label="HS class"
                  optional
                  inputMode="numeric"
                  placeholder="2023"
                  maxLength={4}
                />
              </div>
            </>
          ) : null}

          {step.id === "proof" ? (
            <>
              <TextField
                name="link"
                label="Link"
                optional
                type="url"
                inputMode="url"
                placeholder="https://"
                maxLength={500}
                hint="A post or announcement that confirms it."
              />
              <TextField
                name="filmUrl"
                label="Highlight film"
                optional
                type="url"
                inputMode="url"
                placeholder="https://"
                maxLength={500}
                hint="Hudl, YouTube, X, Instagram, MaxPreps, or Vimeo."
              />
              <FormField
                control={form.control}
                name="note"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>
                      Anything else
                      {values.move === "other" ? null : <Optional />}
                    </FormLabel>
                    <Textarea
                      name={field.name}
                      ref={field.ref}
                      value={field.value}
                      onChange={(event) => field.onChange(event.target.value)}
                      onBlur={field.onBlur}
                      maxLength={1000}
                    />
                    <FormDescription>
                      {/* Players paste their NCAA (Eligibility Center) ID out of habit; we don't keep it. */}
                      Please don&apos;t include an NCAA ID or any other account
                      numbers. We don&apos;t need them.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </>
          ) : null}

          {step.id === "you" ? (
            <>
              <ChoiceField
                name="submitterRole"
                label="You are"
                columns="sm:grid-cols-3"
                options={PLAYER_SUBMITTER_ROLES.map((role) => ({
                  value: role,
                  label: SUBMITTER_ROLE_LABELS[role],
                }))}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  name="submitterName"
                  label="Your name"
                  autoComplete="name"
                  maxLength={120}
                />
                <TextField
                  name="submitterEmail"
                  label="Your email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                />
              </div>
            </>
          ) : null}

          {step.id === "review" ? (
            <Review values={values} onEdit={goTo} />
          ) : null}
        </section>

        {/* A trap for scripts that fill every field. Hidden from people and assistive tech. */}
        <div className="hidden" aria-hidden>
          <label htmlFor="submit-website">Website</label>
          <input
            id="submit-website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            {...form.register("website")}
          />
        </div>

        <div className="flex items-center justify-between gap-3 border-t pt-6">
          <Button
            type="button"
            variant="outline"
            disabled={current === 0 || pending}
            onClick={() => goTo(current - 1)}
          >
            <ArrowLeft aria-hidden />
            Back
          </Button>
          <Button type="submit" disabled={pending}>
            {isLast ? (
              pending ? (
                "Sending…"
              ) : (
                "Send to the editors"
              )
            ) : (
              <>
                Next
                <ArrowRight aria-hidden />
              </>
            )}
          </Button>
        </div>
      </form>
    </Form>
  );
}
