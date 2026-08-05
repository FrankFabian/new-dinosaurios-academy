import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import test from "node:test";
import vm from "node:vm";

const require = createRequire(import.meta.url);
const ts = require("typescript");

async function loadClassesApi({ fetchImpl }) {
  const source = await readFile("src/features/classes/api.ts", "utf8");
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

test("class groups API client loads groups, structure catalogs, and active coaches", async () => {
  const requests = [];
  const { getClassGroupsData } = await loadClassesApi({
    fetchImpl: async (url, options = {}) => {
      requests.push({ url, options });

      return new Response(JSON.stringify({ results: [] }), { status: 200 });
    },
  });

  await getClassGroupsData("csrftoken=csrf-token; sessionid=session-key");

  assert.deepEqual(
    requests.map((request) => request.url),
    [
      "http://backend.test/api/academics/class-groups/",
      "http://backend.test/api/academics/venues/",
      "http://backend.test/api/academics/courts/",
      "http://backend.test/api/academics/disciplines/",
      "http://backend.test/api/academics/categories/",
      "http://backend.test/api/accounts/users/?status=active&role=coach",
    ],
  );
  assert.equal(requests[0].options.credentials, "include");
});

test("classes route delegates management UI to feature components with permission handling", async () => {
  const page = await readFile("src/app/classes/page.tsx", "utf8");

  assert.match(page, /AppShell/);
  assert.match(page, /activeKey="classes"/);
  assert.match(page, /ClassGroupsManagementClient/);
  assert.match(page, /ClassGroupsManagementPage/);
  assert.match(page, /getClassGroupsData/);
  assert.match(page, /messages\.permissionDenied/);
  assert.doesNotMatch(page, /<table/);
});

test("class groups management uses i18n, shadcn table patterns, forms, and visible conflict states", async () => {
  const [messages, page, client, columns, actions, dataTable, packageJson] = await Promise.all([
    readFile("src/lib/i18n/messages.ts", "utf8"),
    readFile("src/features/classes/class-groups-management-page.tsx", "utf8"),
    readFile("src/features/classes/class-groups-management-client.tsx", "utf8"),
    readFile("src/features/classes/components/class-groups-columns.tsx", "utf8"),
    readFile("src/features/classes/actions.ts", "utf8"),
    readFile("src/components/organisms/data-table.tsx", "utf8"),
    readFile("package.json", "utf8"),
  ]);

  assert.match(messages, /classGroups:/);
  assert.match(messages, /genderModes:/);
  assert.match(messages, /conflicts:/);
  assert.match(messages, /disciplines:/);
  assert.match(messages, /weekdays:/);
  assert.match(page, /DataTable/);
  assert.match(page, /createClassGroupAction/);
  assert.match(page, /updateClassGroupAction/);
  assert.match(page, /deactivateClassGroupAction/);
  assert.match(page, /FilteredEmptyState/);
  assert.match(page, /TrueEmptyState/);
  assert.match(page, /ConflictPanel/);
  assert.match(page, /selectedDiscipline/);
  assert.match(page, /FilterSelects/);
  assert.match(page, /ComboboxFilter/);
  assert.match(page, /Command/);
  assert.match(page, /Popover/);
  assert.doesNotMatch(page, /StatusFilterLinks/);
  assert.doesNotMatch(page, /VenueFilterLinks/);
  assert.doesNotMatch(page, /<select/);
  assert.match(client, /useMutation/);
  assert.match(client, /zodResolver/);
  assert.match(client, /override_conflicts/);
  assert.match(client, /weekdays/);
  assert.match(client, /SelectControl/);
  assert.match(client, /Checkbox/);
  assert.doesNotMatch(client, /<select/);
  assert.match(client, /Input/);
  assert.match(client, /Label/);
  assert.match(client, /toast\.success/);
  assert.match(columns, /createClassGroupsColumns/);
  assert.match(columns, /DropdownMenu/);
  assert.match(columns, /Badge/);
  assert.match(actions, /formData\.getAll\("weekdays"\)/);
  assert.match(actions, /schedules: weekdays\.map/);
  assert.match(actions, /revalidatePath\("\/classes"\)/);
  assert.match(dataTable, /useReactTable/);
  assert.match(dataTable, /TableHeader/);
  assert.match(packageJson, /@tanstack\/react-query/);
  assert.match(packageJson, /react-hook-form/);
  assert.match(packageJson, /cmdk/);
  assert.match(packageJson, /radix-ui/);
});
