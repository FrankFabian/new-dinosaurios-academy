import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const ts = require("typescript");

async function loadEnrollmentsApi({ fetchImpl }) {
  const source = await readFile("src/features/enrollments/api.ts", "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  });
  const exports = {};
  const context = vm.createContext({
    FormData,
    Response,
    URLSearchParams,
    fetch: fetchImpl,
    process: {
      env: {
        BACKEND_URL: "http://backend.test",
      },
    },
    require,
    exports,
  });

  context.module = { exports };
  new vm.Script(outputText).runInContext(context);

  return context.module.exports;
}

test("enrollments API client loads enrollments, pricing, scholarships, and catalogs", async () => {
  const requests = [];
  const { getEnrollmentsData } = await loadEnrollmentsApi({
    fetchImpl: async (url, options = {}) => {
      requests.push({ url, options });

      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    },
  });

  await getEnrollmentsData("csrftoken=csrf-token; sessionid=session-key");

  assert.deepEqual(
    requests.map((request) => request.url),
    [
      "http://backend.test/api/enrollments/enrollments/",
      "http://backend.test/api/enrollments/price-rules/",
      "http://backend.test/api/enrollments/scholarships/",
      "http://backend.test/api/people/students/",
      "http://backend.test/api/academics/class-groups/",
      "http://backend.test/api/academics/venues/",
      "http://backend.test/api/academics/disciplines/",
      "http://backend.test/api/academics/categories/",
    ],
  );
  assert.equal(requests[0].options.credentials, "include");
});

test("enrollments route stays thin and delegates management UI to feature components", async () => {
  const page = await readFile("src/app/enrollments/page.tsx", "utf8");

  assert.match(page, /AppShell/);
  assert.match(page, /activeKey="enrollments"/);
  assert.match(page, /EnrollmentsManagementClient/);
  assert.match(page, /EnrollmentsManagementPage/);
  assert.match(page, /getEnrollmentsData/);
  assert.match(page, /messages\.permissionDenied/);
  assert.doesNotMatch(page, /<table/);
});

test("enrollments management uses i18n, data tables, forms, and scholarship permission states", async () => {
  const [messages, page, client, columns, actions, dataTable] = await Promise.all([
    readFile("src/lib/i18n/messages.ts", "utf8"),
    readFile("src/features/enrollments/enrollments-management-page.tsx", "utf8"),
    readFile("src/features/enrollments/enrollments-management-client.tsx", "utf8"),
    readFile("src/features/enrollments/components/enrollments-columns.tsx", "utf8"),
    readFile("src/features/enrollments/actions.ts", "utf8"),
    readFile("src/components/organisms/data-table.tsx", "utf8"),
  ]);

  assert.match(messages, /enrollments:/);
  assert.match(messages, /priceRules:/);
  assert.match(messages, /scholarships:/);
  assert.match(messages, /manage_scholarships/);
  assert.match(page, /DataTable/);
  assert.match(page, /createEnrollmentAction/);
  assert.match(page, /createPriceRuleAction/);
  assert.match(page, /createScholarshipAction/);
  assert.match(page, /FilteredEmptyState/);
  assert.match(page, /TrueEmptyState/);
  assert.match(page, /sectionFilters/);
  assert.match(page, /FilterSelect/);
  assert.match(page, /filter-band/);
  assert.match(page, /subnav/);
  assert.match(client, /useMutation/);
  assert.match(client, /zodResolver/);
  assert.match(client, /EnrollmentForm/);
  assert.match(client, /PriceRuleForm/);
  assert.match(client, /ScholarshipForm/);
  assert.match(client, /toast\.success/);
  assert.match(columns, /createEnrollmentsColumns/);
  assert.match(columns, /accessorKey: "class_group_name"/);
  assert.match(columns, /createPriceRulesColumns/);
  assert.match(columns, /createScholarshipsColumns/);
  assert.match(columns, /messages\.scholarships\.table\.application/);
  assert.match(columns, /messages\.scholarships\.table\.type/);
  assert.match(columns, /messages\.scholarships\.table\.value/);
  assert.match(actions, /revalidatePath\("\/enrollments"\)/);
  assert.match(dataTable, /useReactTable/);
});
