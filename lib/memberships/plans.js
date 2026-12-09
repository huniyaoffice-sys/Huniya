export const MEMBERSHIP_PLANS = ["WEEKLY", "MONTHLY"];

export const MEMBERSHIP_PLAN_LABELS = {
  WEEKLY: "Seminggu",
  MONTHLY: "Sebulan",
};

const TIME_ZONE = "Asia/Jakarta";

export function getMembershipPlanLabel(plan) {
  if (Object.hasOwn(MEMBERSHIP_PLAN_LABELS, plan)) {
    return MEMBERSHIP_PLAN_LABELS[plan];
  }
  return plan ?? "Paket tidak diketahui";
}

function getJakartaDateParts(date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = Object.fromEntries(
    parts
      .filter(({ type }) => type !== "literal")
      .map(({ type, value }) => [type, Number(value)]),
  );

  return {
    year: values.year,
    month: values.month,
    day: values.day,
    hour: values.hour,
    minute: values.minute,
    second: values.second,
    millisecond: date.getUTCMilliseconds(),
  };
}

function fromJakartaDateParts(parts) {
  const targetUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
    parts.millisecond,
  );
  let timestamp = targetUtc;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const actual = getJakartaDateParts(new Date(timestamp));
    const actualAsUtc = Date.UTC(
      actual.year,
      actual.month - 1,
      actual.day,
      actual.hour,
      actual.minute,
      actual.second,
      actual.millisecond,
    );
    timestamp += targetUtc - actualAsUtc;
  }

  return new Date(timestamp);
}

export function calculateMembershipPeriod(startedAt, plan) {
  if (!MEMBERSHIP_PLANS.includes(plan)) {
    throw new TypeError("Membership plan must be WEEKLY or MONTHLY.");
  }

  const start = new Date(startedAt);
  if (Number.isNaN(start.getTime())) {
    throw new TypeError("Membership start date must be valid.");
  }

  const startParts = getJakartaDateParts(start);
  const endParts = { ...startParts };

  if (plan === "WEEKLY") {
    const nextWeek = new Date(
      Date.UTC(
        startParts.year,
        startParts.month - 1,
        startParts.day + 7,
      ),
    );
    endParts.year = nextWeek.getUTCFullYear();
    endParts.month = nextWeek.getUTCMonth() + 1;
    endParts.day = nextWeek.getUTCDate();
  } else {
    const targetMonth = new Date(
      Date.UTC(startParts.year, startParts.month, 1),
    );
    const lastDay = new Date(
      Date.UTC(
        targetMonth.getUTCFullYear(),
        targetMonth.getUTCMonth() + 1,
        0,
      ),
    ).getUTCDate();
    endParts.year = targetMonth.getUTCFullYear();
    endParts.month = targetMonth.getUTCMonth() + 1;
    endParts.day = Math.min(startParts.day, lastDay);
  }

  return {
    startedAt: start,
    expiresAt: fromJakartaDateParts(endParts),
  };
}
