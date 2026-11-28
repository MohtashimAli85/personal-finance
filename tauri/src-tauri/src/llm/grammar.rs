use serde_json::Value;
use std::collections::BTreeSet;

pub fn json_schema_to_gbnf(schema: &Value) -> Result<String, String> {
    let mut ctx = GrammarContext::default();
    let root = ctx.compile(schema)?;
    ctx.rules.insert(0, format!("root ::= {root}"));
    ctx.ensure_builtin_rules();
    Ok(ctx.rules.join("\n"))
}

#[derive(Default)]
struct GrammarContext {
    rules: Vec<String>,
    next_id: usize,
    needs_string: bool,
    needs_number: bool,
    needs_integer: bool,
    needs_boolean: bool,
}

impl GrammarContext {
    fn fresh_name(&mut self, prefix: &str) -> String {
        let name = format!("{prefix}{}", self.next_id);
        self.next_id += 1;
        name
    }

    fn compile(&mut self, schema: &Value) -> Result<String, String> {
        if let Some(value) = schema.get("const") {
            return Ok(json_literal(value));
        }
        if let Some(values) = schema.get("enum") {
            let values = values
                .as_array()
                .ok_or_else(|| "schema enum must be an array".to_string())?;
            if values.is_empty() {
                return Err("schema enum must not be empty".to_string());
            }
            let mut parts = Vec::with_capacity(values.len());
            for value in values {
                parts.push(json_literal(value));
            }
            return Ok(join_alternatives(parts));
        }
        if let Some(options) = schema.get("anyOf") {
            return self.compile_union(options, "anyOf");
        }
        if let Some(options) = schema.get("oneOf") {
            return self.compile_union(options, "oneOf");
        }

        let schema_type = schema
            .get("type")
            .ok_or_else(|| "schema must have type, const, enum, anyOf, or oneOf".to_string())?;
        match schema_type {
            Value::String(kind) => self.compile_type(kind, schema),
            Value::Array(kinds) => {
                let mut parts = Vec::with_capacity(kinds.len());
                for kind in kinds {
                    let kind = kind
                        .as_str()
                        .ok_or_else(|| "schema type array entries must be strings".to_string())?;
                    parts.push(self.compile_type(kind, schema)?);
                }
                Ok(join_alternatives(parts))
            }
            _ => Err("schema type must be a string or array".to_string()),
        }
    }

    fn compile_union(&mut self, options: &Value, label: &str) -> Result<String, String> {
        let options = options
            .as_array()
            .ok_or_else(|| format!("schema {label} must be an array"))?;
        if options.is_empty() {
            return Err(format!("schema {label} must not be empty"));
        }
        let mut parts = Vec::with_capacity(options.len());
        for option in options {
            parts.push(self.compile(option)?);
        }
        Ok(join_alternatives(parts))
    }

    fn compile_type(&mut self, kind: &str, schema: &Value) -> Result<String, String> {
        match kind {
            "object" => self.compile_object(schema),
            "string" => {
                self.needs_string = true;
                Ok("string".to_string())
            }
            "number" => {
                self.needs_number = true;
                Ok("number".to_string())
            }
            "integer" => {
                self.needs_integer = true;
                Ok("integer".to_string())
            }
            "boolean" => {
                self.needs_boolean = true;
                Ok("boolean".to_string())
            }
            "null" => Ok("\"null\"".to_string()),
            "array" => self.compile_array(schema),
            _ => Err(format!("unsupported schema type: {kind}")),
        }
    }

    fn compile_object(&mut self, schema: &Value) -> Result<String, String> {
        let properties = schema
            .get("properties")
            .and_then(Value::as_object)
            .ok_or_else(|| "object schema must have properties".to_string())?;
        let required = schema
            .get("required")
            .and_then(Value::as_array)
            .map(|values| {
                values
                    .iter()
                    .filter_map(Value::as_str)
                    .collect::<BTreeSet<_>>()
            })
            .unwrap_or_default();
        let additional = schema
            .get("additionalProperties")
            .and_then(Value::as_bool)
            .unwrap_or(true);
        if !additional {
            for key in properties.keys() {
                if !required.contains(key.as_str()) {
                    return Err(
                        "object schema with additionalProperties false must require all properties"
                            .to_string(),
                    );
                }
            }
        }

        let mut entries = Vec::with_capacity(properties.len());
        for (key, value) in properties {
            if !required.contains(key.as_str()) {
                return Err(format!(
                    "optional object properties are not supported: {key}"
                ));
            }
            let value_rule = self.compile(value)?;
            entries.push((key.clone(), value_rule));
        }

        if entries.is_empty() {
            return Ok("\"{\" ws \"}\"".to_string());
        }

        let mut parts = vec!["\"{\"".to_string(), "ws".to_string()];
        for (index, (key, value_rule)) in entries.iter().enumerate() {
            if index > 0 {
                parts.push("\",\"".to_string());
                parts.push("ws".to_string());
            }
            let key_literal = json_literal(&Value::String(key.clone()));
            parts.push(key_literal);
            parts.push("ws".to_string());
            parts.push("\":\"".to_string());
            parts.push("ws".to_string());
            parts.push(value_rule.clone());
        }
        parts.push("ws".to_string());
        parts.push("\"}\"".to_string());

        let rule_name = self.fresh_name("object");
        self.rules
            .push(format!("{rule_name} ::= {}", parts.join(" ")));
        Ok(rule_name)
    }

    fn compile_array(&mut self, schema: &Value) -> Result<String, String> {
        let items = schema
            .get("items")
            .ok_or_else(|| "array schema must have items".to_string())?;
        let item_rule = self.compile(items)?;
        let rule_name = self.fresh_name("array");
        let inner = self.fresh_name("arrayitems");
        self.rules
            .push(format!("{rule_name} ::= \"[\" ws ({inner})? ws \"]\""));
        self.rules.push(format!(
            "{inner} ::= {item_rule} (ws \",\" ws {item_rule})*"
        ));
        Ok(rule_name)
    }

    fn ensure_builtin_rules(&mut self) {
        if self.needs_string {
            self.rules
                .push("string ::= \"\\\"\" stringchar* \"\\\"\"".to_string());
            self.rules.push(
                "stringchar ::= [^\"\\\\\\x00-\\x1F] | \"\\\\\" [\"\\\\/bfnrt] | \"\\\\u\" hex hex hex hex"
                    .to_string(),
            );
            self.rules.push("hex ::= [0-9a-fA-F]".to_string());
        }
        if self.needs_number {
            self.rules.push(
                "number ::= \"-\"? (\"0\" | [1-9] [0-9]*) (\".\" [0-9]+)? ([eE] [+-]? [0-9]+)?"
                    .to_string(),
            );
        }
        if self.needs_integer {
            self.rules
                .push("integer ::= \"-\"? (\"0\" | [1-9] [0-9]*)".to_string());
        }
        if self.needs_boolean {
            self.rules
                .push("boolean ::= \"true\" | \"false\"".to_string());
        }
        self.rules.push("ws ::= [ \\t\\n\\r]*".to_string());
    }
}

fn join_alternatives(parts: Vec<String>) -> String {
    if parts.len() == 1 {
        parts[0].clone()
    } else {
        format!("({})", parts.join(" | "))
    }
}

fn json_literal(value: &Value) -> String {
    let json = serde_json::to_string(value).unwrap_or_else(|_| "null".to_string());
    format!("\"{}\"", escape_gbnf_string(&json))
}

fn escape_gbnf_string(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for ch in value.chars() {
        match ch {
            '\\' => out.push_str("\\\\"),
            '"' => out.push_str("\\\""),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if c.is_control() => {
                let code = c as u32;
                out.push_str(&format!("\\x{code:02X}"));
            }
            c => out.push(c),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::json_schema_to_gbnf;
    use serde_json::json;

    #[test]
    fn quick_add_enum_schema_produces_grammar() {
        let schema = json!({
            "type": "object",
            "additionalProperties": false,
            "required": ["amount", "type", "category", "notes"],
            "properties": {
                "amount": { "type": "number" },
                "type": { "type": "string", "enum": ["payment", "deposit"] },
                "category": {
                    "type": "string",
                    "enum": ["Groceries", "Food", "Transport", "Bills", "Shopping", "Health", "Family", "Salary", "Other"]
                },
                "notes": { "type": "string" }
            }
        });
        let grammar = json_schema_to_gbnf(&schema).expect("grammar");
        assert!(grammar.starts_with("root ::= "));
        assert!(grammar.contains("\"\\\"payment\\\"\""));
        assert!(grammar.contains("\"\\\"deposit\\\"\""));
        assert!(grammar.contains("\"\\\"Groceries\\\"\""));
        assert!(grammar.contains("\"\\\"Salary\\\"\""));
        assert!(grammar.contains("\"\\\"amount\\\"\""));
        assert!(grammar.contains("number ::= "));
        assert!(grammar.contains("string ::= "));
    }

    #[test]
    fn rejects_optional_properties() {
        let schema = json!({
            "type": "object",
            "properties": { "name": { "type": "string" } }
        });
        let error = json_schema_to_gbnf(&schema).expect_err("should reject optional");
        assert!(error.contains("optional object properties"));
    }
}
