export * as ReviewGraphServices from "./services.js"

import ts from "typescript"
import type { Resolver } from "./vendor/resolve.js"

/** A service class: the file that declares it and its name there. */
export interface Service {
  readonly file: string
  readonly name: string
}

/** A `service.method` reference. */
export interface Use {
  readonly service: Service
  readonly method: string
  readonly line: number
}

/** A named function inside a top-level declaration, such as one method of a layer. */
export interface Unit {
  readonly name: string
  readonly top: string
  readonly start: number
  readonly end: number
  readonly node: ts.Node
}

type Declared = ts.VariableDeclaration | ts.ParameterDeclaration | ts.BindingElement | ts.FunctionDeclaration

/**
 * Reads what import resolution cannot see: which service a variable holds, and which function implements a service's
 * method. It works on syntax alone, so it needs no type checker and no installed packages. An unfamiliar pattern
 * yields no result rather than a guess.
 */
export function make(resolver: Resolver, read: (path: string) => string | null) {
  const sources = new Map<string, ts.SourceFile | null>()
  const declaredServices = new Map<string, Map<string, ts.TypeNode | undefined>>()
  const fileUnits = new Map<string, readonly Unit[]>()
  const scopes = new WeakMap<ts.Node, Map<string, Declared>>()

  const source = (path: string) => {
    const known = sources.get(path)
    if (known !== undefined) return known
    const text = /\.[cm]?[jt]sx?$/.test(path) ? read(path) : null
    const parsed =
      text === null
        ? null
        : ts.createSourceFile(
            path,
            text,
            ts.ScriptTarget.Latest,
            true,
            path.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
          )
    sources.set(path, parsed)
    return parsed
  }

  /** Service classes of a file, with the type each one holds. */
  const services = (path: string) => {
    const known = declaredServices.get(path)
    if (known) return known
    const found = new Map(
      [...(source(path)?.statements ?? [])]
        .flatMap((statement) =>
          ts.isModuleDeclaration(statement) && statement.body && ts.isModuleBlock(statement.body)
            ? statement.body.statements.map((inner) => ({ statement: inner, prefix: `${statement.name.text}.` }))
            : [{ statement, prefix: "" }],
        )
        .flatMap(({ statement, prefix }) => {
          if (!ts.isClassDeclaration(statement) || !statement.name) return []
          const base = statement.heritageClauses?.[0]?.types[0]?.expression
          if (!base || !ts.isCallExpression(base)) return []
          const call = ts.isCallExpression(base.expression) ? base.expression : base
          if (!/^(Context\.)?Service$/.test(call.expression.getText())) return []
          return [[prefix + statement.name.text, call.typeArguments?.[1]] as const]
        }),
    )
    declaredServices.set(path, found)
    return found
  }

  /** Follows `export * as Name from "./file.js"` to the file it stands for. */
  const exportedNamespace = (file: string, name: string, seen: Set<string>): string | null => {
    if (seen.has(file)) return null
    seen.add(file)
    const info = resolver.info(file)
    const direct = info?.reexports.get(name)
    if (direct && "spec" in direct) {
      const target = resolver.resolveModule(file, direct.spec)
      if (!target || direct.imported === "*") return target
      return exportedNamespace(target, direct.imported, seen)
    }
    for (const spec of info?.starExports ?? []) {
      const target = resolver.resolveModule(file, spec)
      const hit = target && exportedNamespace(target, name, seen)
      if (hit) return hit
    }
    return null
  }

  const imported = (path: string, name: string) => {
    const binding = resolver.info(path)?.imports.get(name)
    const file = binding && resolver.resolveModule(path, binding.spec)
    return file ? { file, name: binding.imported } : null
  }

  const named = (path: string, name: string): Service | null => {
    if (resolver.info(path)?.topNames.has(name)) return { file: path, name }
    const target = imported(path, name)
    return target && resolver.resolveExport(target.file, target.name)
  }

  /** What `Name` or `Namespace.Name` refers to. */
  const lookup = (path: string, node: ts.Node): Service | null => {
    if (ts.isIdentifier(node)) {
      const block = ancestors(node).find(
        (item): item is ts.ModuleDeclaration =>
          ts.isModuleDeclaration(item) &&
          !!item.body &&
          ts.isModuleBlock(item.body) &&
          item.body.statements.some(
            (inner) =>
              (ts.isClassDeclaration(inner) || ts.isInterfaceDeclaration(inner)) && inner.name?.text === node.text,
          ),
      )
      return block ? { file: path, name: `${block.name.text}.${node.text}` } : named(path, node.text)
    }
    const parts = ts.isPropertyAccessExpression(node)
      ? { left: node.expression, right: node.name.text }
      : ts.isQualifiedName(node)
        ? { left: node.left, right: node.right.text }
        : undefined
    if (!parts || !ts.isIdentifier(parts.left)) return null
    const target = imported(path, parts.left.text)
    const file =
      target && (target.name === "*" ? target.file : exportedNamespace(target.file, target.name, new Set<string>()))
    if (file) return resolver.resolveExport(file, parts.right)
    const outer = named(path, parts.left.text)
    return outer && { file: outer.file, name: `${outer.name}.${parts.right}` }
  }

  const known = (service: Service | null) => (service && services(service.file).has(service.name) ? service : null)

  /** The service class an expression names. */
  const serviceClass = (path: string, input: ts.Node | undefined) => {
    const node = unwrap(input)
    return node && (ts.isIdentifier(node) || ts.isPropertyAccessExpression(node)) ? known(lookup(path, node)) : null
  }

  /** The service a type annotation describes: `Project.Interface` or `Project.Service["Service"]`. */
  const serviceType = (path: string, type: ts.TypeNode | undefined): Service | null => {
    if (!type) return null
    if (ts.isIndexedAccessTypeNode(type)) {
      const object = ts.isParenthesizedTypeNode(type.objectType) ? type.objectType.type : type.objectType
      if (ts.isTypeReferenceNode(object)) return known(lookup(path, object.typeName))
      return ts.isTypeQueryNode(object) ? known(lookup(path, object.exprName)) : null
    }
    if (ts.isTypeQueryNode(type))
      return ts.isQualifiedName(type.exprName) && type.exprName.right.text === "Service"
        ? known(lookup(path, type.exprName.left))
        : null
    if (!ts.isTypeReferenceNode(type)) return null
    const target = lookup(path, type.typeName)
    if (!target) return null
    const match = [...services(target.file)].find(([name, shape]) => {
      if (!shape || !ts.isTypeReferenceNode(shape)) return false
      const prefix = name.includes(".") ? `${name.split(".")[0]}.` : ""
      return prefix + shape.typeName.getText() === target.name
    })
    return match ? { file: target.file, name: match[0] } : null
  }

  const scope = (node: ts.Node) => {
    const cached = scopes.get(node)
    if (cached) return cached
    const names = new Map<string, Declared>()
    const add = (name: ts.BindingName, declared: Declared) => {
      if (ts.isIdentifier(name)) return void names.set(name.text, declared)
      name.elements.forEach((item) => {
        if (ts.isBindingElement(item)) add(item.name, item)
      })
    }
    if (ts.isFunctionLike(node)) node.parameters.forEach((item) => add(item.name, item))
    if (ts.isBlock(node) || ts.isSourceFile(node) || ts.isModuleBlock(node) || ts.isCaseOrDefaultClause(node))
      node.statements.forEach((item) => {
        if (ts.isVariableStatement(item)) item.declarationList.declarations.forEach((entry) => add(entry.name, entry))
        if (ts.isFunctionDeclaration(item) && item.name) add(item.name, item)
      })
    if (
      (ts.isForStatement(node) || ts.isForOfStatement(node) || ts.isForInStatement(node)) &&
      node.initializer &&
      ts.isVariableDeclarationList(node.initializer)
    )
      node.initializer.declarations.forEach((item) => add(item.name, item))
    scopes.set(node, names)
    return names
  }

  /** The nearest declaration of a name, so a local variable hides a service of the same name. */
  const declaration = (node: ts.Identifier) =>
    ancestors(node)
      .map((item) => scope(item).get(node.text))
      .find((item) => item !== undefined)

  /** The service an expression holds an instance of. */
  const instance = (path: string, input: ts.Node | undefined, depth = 0): Service | null => {
    const node = unwrap(input)
    if (!node || depth > 5) return null
    if (ts.isYieldExpression(node))
      return serviceClass(path, node.expression) ?? instance(path, node.expression, depth + 1)
    // yield* Effect.serviceOption(Service), unwrapped by Option.getOrUndefined
    if (ts.isCallExpression(node)) {
      const callee = node.expression.getText()
      if (callee === "Effect.serviceOption") return serviceClass(path, node.arguments[0])
      return /^Option\.getOr(Undefined|Null|Throw)$/.test(callee) ? instance(path, node.arguments[0], depth + 1) : null
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken)
      return instance(path, node.left, depth + 1) ?? instance(path, node.right, depth + 1)
    if (!ts.isIdentifier(node)) return null
    const declared = declaration(node)
    if (!declared) return null
    if (ts.isVariableDeclaration(declared))
      return serviceType(path, declared.type) ?? instance(path, declared.initializer, depth + 1)
    if (!ts.isParameter(declared)) return null
    return serviceType(path, declared.type) ?? callbackService(path, declared)
  }

  /** `Service.use((x) => ...)`, `Effect.map(Service, (x) => ...)` and `Service.pipe(Effect.map((x) => ...))`. */
  const callbackService = (path: string, parameter: ts.ParameterDeclaration) => {
    const callback = parameter.parent
    const call = callback.parent
    if (!ts.isCallExpression(call) || callback.parameters[0] !== parameter) return null
    if (ts.isPropertyAccessExpression(call.expression) && /^use(Sync)?$/.test(call.expression.name.text))
      return serviceClass(path, call.expression.expression)
    if (!/^Effect\.(map|flatMap|andThen|tap)$/.test(call.expression.getText())) return null
    if (call.arguments.length === 2 && call.arguments[1] === callback) return serviceClass(path, call.arguments[0])
    const pipe = call.parent
    return ts.isCallExpression(pipe) &&
      pipe.arguments[0] === call &&
      ts.isPropertyAccessExpression(pipe.expression) &&
      pipe.expression.name.text === "pipe"
      ? serviceClass(path, pipe.expression.expression)
      : null
  }

  const uses = (path: string): readonly Use[] => {
    const file = source(path)
    if (!file) return []
    return descendants(file).flatMap((node) => {
      if (ts.isPropertyAccessExpression(node)) {
        const service = instance(path, node.expression)
        return service ? [{ service, method: node.name.text, line: lineOf(file, node.name.getStart()) }] : []
      }
      if (!ts.isBindingElement(node) || !ts.isObjectBindingPattern(node.parent)) return []
      const owner = node.parent.parent
      const key = node.propertyName ?? node.name
      if (!ts.isVariableDeclaration(owner) || !ts.isIdentifier(key)) return []
      const service = instance(path, owner.initializer)
      return service ? [{ service, method: key.text, line: lineOf(file, key.getStart()) }] : []
    })
  }

  const units = (path: string) => {
    const cached = fileUnits.get(path)
    if (cached) return cached
    const file = source(path)
    const found: Unit[] = []
    const add = (top: string, name: string, node: ts.Node, from: ts.Node) =>
      found.push({
        top,
        name: `${top}.${name}`,
        node,
        start: lineOf(file!, from.getStart()),
        end: lineOf(file!, node.end),
      })
    const visit = (node: ts.Node, top: string): void => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && isFunctionValue(node.initializer))
        return void add(top, node.name.text, node, node.parent.parent)
      if (ts.isFunctionDeclaration(node) && node.name) return void add(top, node.name.text, node, node)
      if (
        ts.isPropertyAssignment(node) &&
        isFunctionValue(node.initializer) &&
        ts.isObjectLiteralExpression(node.parent) &&
        ts.isCallExpression(node.parent.parent) &&
        isImplementation(node.parent.parent)
      )
        return void add(top, node.name.getText(), node, node)
      // handlers.handle("name", fn).handle(...): each link of the chain contains the ones before it.
      if (
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        /^handle/.test(node.expression.name.text) &&
        node.arguments[0] &&
        ts.isStringLiteral(node.arguments[0])
      ) {
        visit(node.expression.expression, top)
        return void add(top, node.arguments[0].text, node, node.arguments[0])
      }
      ts.forEachChild(node, (child) => visit(child, top))
    }
    file?.statements.filter(ts.isVariableStatement).forEach((statement) =>
      statement.declarationList.declarations.forEach((item) => {
        if (!ts.isIdentifier(item.name) || !item.initializer) return
        // The declaration itself is already a row; only look inside it.
        const top = item.name.text
        ts.forEachChild(item, (child) => visit(child, top))
      }),
    )
    fileUnits.set(path, found)
    return found
  }

  /** The innermost named function around a line. */
  const unitAt = (path: string, line: number) =>
    units(path)
      .filter((unit) => line >= unit.start && line <= unit.end)
      .sort((a, b) => a.end - a.start - (b.end - b.start))[0]

  /** Where each method of the services implemented in a file is written, as line numbers. */
  const implementations = (path: string) => {
    const file = source(path)
    if (!file) return []
    return descendants(file).flatMap((node) => {
      if (!ts.isCallExpression(node) || !isImplementation(node)) return []
      const service = ts.isPropertyAccessExpression(node.expression)
        ? serviceClass(path, node.expression.name.text === "of" ? node.expression.expression : node.arguments[0])
        : null
      const last = unwrap(node.arguments.at(-1))
      const declared = last && ts.isIdentifier(last) ? declaration(last) : undefined
      const object = declared && ts.isVariableDeclaration(declared) ? unwrap(declared.initializer) : last
      if (!service || !object || !ts.isObjectLiteralExpression(object)) return []
      return object.properties.flatMap((property) => {
        if (!property.name) return []
        const value = ts.isShorthandPropertyAssignment(property)
          ? property.name
          : ts.isPropertyAssignment(property)
            ? unwrap(property.initializer)
            : undefined
        const written = value && ts.isIdentifier(value) ? declaration(value) : undefined
        return [{ service, method: property.name.getText(), line: lineOf(file, (written ?? property).getStart()) }]
      })
    })
  }

  /** Functions of the same declaration that the given lines refer to by name. */
  const localUses = (path: string, lines: ReadonlySet<number>) => {
    const file = source(path)
    if (!file) return []
    const byNode = new Map(units(path).map((unit) => [unit.node, unit]))
    return descendants(file).flatMap((node) => {
      if (!ts.isIdentifier(node)) return []
      const line = lineOf(file, node.getStart())
      if (!lines.has(line)) return []
      if (ts.isPropertyAccessExpression(node.parent) && node.parent.name === node) return []
      if (ts.isPropertyAssignment(node.parent) && node.parent.name === node) return []
      const declared = declaration(node)
      const unit = declared && declared.name !== node ? byNode.get(declared) : undefined
      return unit ? [{ line, unit }] : []
    })
  }

  const hasUnit = (path: string, name: string) => units(path).some((unit) => unit.name === name)

  return { uses, unitAt, hasUnit, implementations, localUses }
}

export type Reader = ReturnType<typeof make>

function unwrap(input: ts.Node | undefined): ts.Node | undefined {
  if (!input) return undefined
  if (
    ts.isParenthesizedExpression(input) ||
    ts.isAsExpression(input) ||
    ts.isNonNullExpression(input) ||
    ts.isSatisfiesExpression(input)
  )
    return unwrap(input.expression)
  return input
}

const isFunction = (node: ts.Node | undefined) => !!node && (ts.isArrowFunction(node) || ts.isFunctionExpression(node))

/** A function, or one wrapped as `Effect.fn("name")(function* () {})` or `Effect.fnUntraced(function* () {})`. */
function isFunctionValue(input: ts.Node | undefined) {
  const node = unwrap(input)
  if (!node || !ts.isCallExpression(node)) return isFunction(node)
  const callee = ts.isCallExpression(node.expression) ? node.expression.expression : node.expression
  return /^Effect\.fn(Untraced)?$/.test(callee.getText()) && node.arguments.some((item) => isFunction(unwrap(item)))
}

/** `Service.of({ ... })` or `Layer.succeed(Service, { ... })`. */
const isImplementation = (node: ts.CallExpression) =>
  /(^|\.)Service\.of$|^of$|^Layer\.succeed$/.test(node.expression.getText())

function ancestors(node: ts.Node): ts.Node[] {
  return node.parent ? [node.parent, ...ancestors(node.parent)] : []
}

function descendants(root: ts.Node) {
  const found: ts.Node[] = []
  const visit = (node: ts.Node) => {
    found.push(node)
    ts.forEachChild(node, visit)
  }
  visit(root)
  return found
}

const lineOf = (file: ts.SourceFile, position: number) => file.getLineAndCharacterOfPosition(position).line + 1
