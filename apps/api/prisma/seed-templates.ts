/**
 * Starter program templates, one for each kind of work Nirmaan runs. Insert-only and idempotent:
 * a template that already exists (by name) is left alone, so edits made through the API are kept.
 * Run with `npm run db:seed:templates`.
 */
import { PrismaClient } from "@prisma/client";

interface Starter {
  name: string;
  description: string;
  siteLabel: string;
  kpis: { name: string; unit: string; type: "ACTIVITY" | "OUTPUT" | "OUTCOME"; aggregation: "CUMULATIVE" | "INCREMENTAL"; frequency?: "MONTHLY" | "QUARTERLY" }[];
  milestones: { title: string; description?: string; dueAfterDays: number }[];
}

const STARTERS: Starter[] = [
  {
    name: "School digital learning",
    description: "Digital classrooms, labs or coding in government schools.",
    siteLabel: "School",
    kpis: [
      { name: "Students enrolled", unit: "students", type: "OUTPUT", aggregation: "CUMULATIVE" },
      { name: "Classes held", unit: "classes", type: "ACTIVITY", aggregation: "INCREMENTAL" },
      { name: "Students passing the end assessment", unit: "students", type: "OUTCOME", aggregation: "CUMULATIVE", frequency: "QUARTERLY" },
    ],
    milestones: [
      { title: "Schools agreed and surveyed", dueAfterDays: 30 },
      { title: "Equipment installed", dueAfterDays: 75 },
      { title: "Teachers trained", dueAfterDays: 105 },
      { title: "Classes running in all schools", dueAfterDays: 135 },
      { title: "End assessment done", dueAfterDays: 330 },
    ],
  },
  {
    name: "Lake restoration",
    description: "Cleaning and restoring a lake with the community.",
    siteLabel: "Lake",
    kpis: [
      { name: "Silt and waste removed", unit: "tonnes", type: "OUTPUT", aggregation: "INCREMENTAL" },
      { name: "Saplings planted", unit: "saplings", type: "OUTPUT", aggregation: "INCREMENTAL" },
      { name: "Volunteers taking part", unit: "volunteers", type: "ACTIVITY", aggregation: "INCREMENTAL" },
    ],
    milestones: [
      { title: "Survey and permissions done", dueAfterDays: 45 },
      { title: "Clean-up complete", dueAfterDays: 150 },
      { title: "Plantation complete", dueAfterDays: 240 },
      { title: "Handed over to the community", dueAfterDays: 330 },
    ],
  },
  {
    name: "Women vocational training",
    description: "Skills training for women, with certification and placement.",
    siteLabel: "Training centre",
    kpis: [
      { name: "Women enrolled", unit: "women", type: "OUTPUT", aggregation: "CUMULATIVE" },
      { name: "Women certified", unit: "women", type: "OUTPUT", aggregation: "CUMULATIVE" },
      { name: "Women in work or self-employed", unit: "women", type: "OUTCOME", aggregation: "CUMULATIVE", frequency: "QUARTERLY" },
    ],
    milestones: [
      { title: "Centres ready and batch enrolled", dueAfterDays: 45 },
      { title: "First batch certified", dueAfterDays: 150 },
      { title: "Placement drive done", dueAfterDays: 240 },
      { title: "Follow-up after six months", dueAfterDays: 330 },
    ],
  },
];

async function main(): Promise<void> {
  const prisma = new PrismaClient();
  try {
    for (const starter of STARTERS) {
      if (await prisma.programTemplate.findUnique({ where: { name: starter.name } })) continue;
      await prisma.programTemplate.create({
        data: {
          name: starter.name,
          description: starter.description,
          siteLabel: starter.siteLabel,
          kpis: { create: starter.kpis.map((k, i) => ({ ...k, frequency: k.frequency ?? "MONTHLY", sortOrder: i })) },
          milestones: { create: starter.milestones.map((m, i) => ({ ...m, sortOrder: i })) },
        },
      });
    }
    // Give the demo programme lead the first programme, when that account exists and has none.
    const lead = await prisma.user.findUnique({ where: { email: "program@nirman.org" }, select: { id: true } });
    const first = await prisma.programTemplate.findUnique({ where: { name: STARTERS[0]?.name ?? "" }, select: { id: true } });
    if (lead && first && !(await prisma.programLead.count({ where: { programId: first.id } }))) {
      await prisma.programLead.create({ data: { programId: first.id, userId: lead.id } });
    }
    console.log(`Program templates ready: ${STARTERS.map((s) => s.name).join(", ")}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
