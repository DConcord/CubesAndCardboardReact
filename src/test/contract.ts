import Ajv from "ajv";
import yaml from "js-yaml";
import { inject } from "vitest";

declare module "vitest" {
  interface ProvidedContext {
    swagger: string;
  }
}

// Checks requests against the API's own rules, at the commit pinned in contract/source.json.
type Operation = {
  parameters?: { name: string; in: string; required?: boolean; schema: object }[];
  requestBody?: { content: { "application/json": { schema: object } } };
};
const swagger = yaml.load(inject("swagger")) as { paths: Record<string, Record<string, Operation>> };
const { paths } = swagger;

const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const options = { strict: false, allErrors: true, formats: { uuid, email: true } } as const;
const ajv = new Ajv(options);
ajv.addSchema(swagger, "swagger"); // the whole file, so a schema can use $ref to another part of it
const queryAjv = new Ajv({ ...options, coerceTypes: true }); // query values always arrive as text

/** What the API would reject in the query. A name the contract does not list is a problem too. */
export function queryProblems(method: string, path: string, query: Record<string, string>): string[] {
  const operation = paths[`/${path}`]?.[method.toLowerCase()];
  if (!operation) return [`${method} /${path} is not in the contract`];
  const known = (operation.parameters ?? []).filter((parameter) => parameter.in === "query");
  const problem = (name: string, reason: string) => `${method} /${path} query ${name} ${reason}`;
  return [
    ...Object.keys(query)
      .filter((name) => !known.some((parameter) => parameter.name === name))
      .map((name) => problem(name, "is not in the contract")),
    ...known.flatMap(({ name, required, schema }) => {
      if (!(name in query)) return required ? [problem(name, "is missing")] : [];
      return queryAjv.validate(schema, query[name]) ? [] : [problem(name, queryAjv.errors![0].message!)];
    }),
  ];
}

/** What the API would reject in the body, or undefined if the contract does not describe one. */
export function contractProblems(method: string, path: string, body: unknown): string[] | undefined {
  if (!paths[`/${path}`]?.[method.toLowerCase()]?.requestBody) return undefined;
  const route = `~1${path.replaceAll("/", "~1")}/${method.toLowerCase()}`;
  const schema = { $ref: `swagger#/paths/${route}/requestBody/content/application~1json/schema` };
  const sent = JSON.parse(JSON.stringify(body)); // drops undefined fields, as a real request does
  if (ajv.validate(schema, sent)) return [];
  return ajv.errors!.map(
    ({ instancePath, message, params }) =>
      `${method} /${path} ${instancePath || "body"} ${message} ${params.additionalProperty ?? ""}`.trim()
  );
}
