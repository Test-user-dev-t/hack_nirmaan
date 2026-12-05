import { createApp } from "@/app";
import { prisma } from "@/lib/db";

const port = Number(process.env.API_PORT || process.env.PORT || 4000);

const server = createApp().listen(port, () => {
  console.log(`API listening on port ${port}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => {
      void prisma.$disconnect().finally(() => process.exit(0));
    });
  });
}
