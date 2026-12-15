"""Harbor 单题诊断明细的宿主边界：只读取固定文件名的普通文件并做字段投影校验。"""

import json
import math
import os
import re
import stat
from datetime import datetime
from pathlib import Path

DIAGNOSTIC_FILES = ("model-calls.jsonl", "context.jsonl", "tool-calls.jsonl")
MAX_DIAGNOSTIC_BYTES = 2 * 1024 * 1024
MAX_SAFE_INTEGER = 2**53 - 1

SAFE_IDENTIFIER = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$")
SAFE_MODEL = re.compile(r"^[A-Za-z0-9_][A-Za-z0-9_./:+-]{0,190}$")
SAFE_TOOL_NAME = re.compile(r"^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$")
SAFE_ERROR_CODE = re.compile(r"^[A-Z][A-Z0-9_]{0,63}$")
ISO_TIME = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$")

MODEL_CALL_KEYS = frozenset({
    "goalId", "runId", "callId", "stepIndex", "executionUnitId", "stage", "model",
    "startedAt", "endedAt", "outcome", "gap", "requestDurationMs", "decodeDurationMs",
    "usageSource", "inputTokens", "cachedInputTokens", "outputTokens", "estimatedInputTokens",
})
CONTEXT_KEYS = frozenset({
    "goalId", "runId", "callId", "stepIndex", "executionUnitId", "stage", "method", "unit",
    "total", "messageCount", "toolCount", "parts", "compaction", "truncation",
})
CONTEXT_PART_KEYS = frozenset({
    "systemPrompt", "toolDefinitions", "currentTask",
    "historyMessages", "toolObservations", "other",
})
TOOL_CALL_KEYS = frozenset({
    "goalId", "runId", "actionId", "toolId", "executionUnitId", "stepIndex",
    "sequenceStart", "sequenceEnd", "startedAt", "endedAt", "durationMs", "attempts",
    "outcome", "errorCode", "inputBytes", "outputBytes", "inputTruncated", "outputTruncated",
})


class _InvalidJson(ValueError):
    pass


def _non_negative_int(value, maximum=MAX_SAFE_INTEGER):
    return type(value) is int and 0 <= value <= maximum


def _positive_int(value):
    return _non_negative_int(value) and value > 0


def _optional(value, predicate):
    return value is None or predicate(value)


def _safe_identifier(value):
    return isinstance(value, str) and SAFE_IDENTIFIER.fullmatch(value) is not None


def _iso_time(value):
    if not isinstance(value, str) or ISO_TIME.fullmatch(value) is None:
        return False
    try:
        datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        return False
    return True


def _positive_duration(value):
    if type(value) is int:
        return value > 0
    if type(value) is float:
        return math.isfinite(value) and value > 0
    return False


def _valid_model_call(row, expected):
    if not isinstance(row, dict) or set(row) != MODEL_CALL_KEYS:
        return False
    if not all(_safe_identifier(row[key]) for key in ("goalId", "runId", "callId")):
        return False
    if not _optional(row["stepIndex"], _non_negative_int):
        return False
    if not _optional(row["executionUnitId"], _safe_identifier):
        return False
    if row["stage"] not in (None, "think", "decide"):
        return False
    if row["model"] is not None and not (isinstance(row["model"], str) and SAFE_MODEL.fullmatch(row["model"])):
        return False
    if not _optional(row["startedAt"], _iso_time) or not _optional(row["endedAt"], _iso_time):
        return False
    outcome = row["outcome"]
    if outcome not in ("completed", "failed", "cancelled", "unresolved"):
        return False
    if type(row["gap"]) is not bool:
        return False
    if not _optional(row["requestDurationMs"], _positive_duration):
        return False
    if not _optional(row["decodeDurationMs"], _positive_duration):
        return False
    if not all(_optional(row[key], _non_negative_int)
               for key in ("inputTokens", "cachedInputTokens", "outputTokens", "estimatedInputTokens")):
        return False
    source = row["usageSource"]
    if source not in (None, "provider_reported", "estimated", "unavailable"):
        return False
    if outcome == "unresolved":
        if source is not None or row["endedAt"] is not None:
            return False
        return all(row[key] is None for key in
                   ("inputTokens", "cachedInputTokens", "outputTokens", "estimatedInputTokens"))
    if row["endedAt"] is None or source is None:
        return False
    if source == "provider_reported":
        if row["inputTokens"] is None or row["outputTokens"] is None or row["estimatedInputTokens"] is not None:
            return False
        cached = row["cachedInputTokens"]
        if cached is not None and (row["inputTokens"] <= 0 or cached > row["inputTokens"]):
            return False
        return True
    if source == "estimated":
        return (row["estimatedInputTokens"] is not None
                and row["inputTokens"] is None and row["cachedInputTokens"] is None and row["outputTokens"] is None)
    return all(row[key] is None for key in
               ("inputTokens", "cachedInputTokens", "outputTokens", "estimatedInputTokens"))


def _valid_context(row, expected):
    if not isinstance(row, dict) or not (CONTEXT_KEYS <= set(row) <= CONTEXT_KEYS | {"encoding"}):
        return False
    if not all(_safe_identifier(row[key]) for key in ("goalId", "runId", "callId")):
        return False
    if not _non_negative_int(row["stepIndex"]):
        return False
    if not _optional(row["executionUnitId"], _safe_identifier):
        return False
    if row["stage"] not in (None, "think", "decide"):
        return False
    method, unit = row["method"], row["unit"]
    if method == "character-v1":
        if unit != "character" or "encoding" in row:
            return False
    elif method == "token-encoding":
        if unit != "token":
            return False
        if "encoding" in row and row["encoding"] not in ("cl100k_base", "o200k_base"):
            return False
    else:
        return False
    if not all(_non_negative_int(row[key]) for key in ("total", "messageCount", "toolCount")):
        return False
    parts = row["parts"]
    if not isinstance(parts, dict) or set(parts) != CONTEXT_PART_KEYS:
        return False
    if not all(_non_negative_int(value) for value in parts.values()):
        return False
    if sum(parts.values()) != row["total"]:
        return False
    if not _optional(row["compaction"], lambda value: type(value) is bool):
        return False
    return _optional(row["truncation"], lambda value: type(value) is bool)


def _valid_tool_call(row, expected):
    if not isinstance(row, dict) or set(row) != TOOL_CALL_KEYS:
        return False
    if not all(_safe_identifier(row[key]) for key in ("goalId", "runId", "actionId")):
        return False
    if not (isinstance(row["toolId"], str) and SAFE_TOOL_NAME.fullmatch(row["toolId"])):
        return False
    if not _optional(row["executionUnitId"], _safe_identifier):
        return False
    if not _optional(row["stepIndex"], _non_negative_int):
        return False
    if not _non_negative_int(row["sequenceStart"]) or not _non_negative_int(row["sequenceEnd"]):
        return False
    if row["sequenceStart"] > row["sequenceEnd"]:
        return False
    started, ended = row["startedAt"], row["endedAt"]
    if not _optional(started, _iso_time) or not _optional(ended, _iso_time):
        return False
    if started is not None and ended is not None:
        elapsed = (datetime.fromisoformat(ended.replace("Z", "+00:00"))
                   - datetime.fromisoformat(started.replace("Z", "+00:00"))).total_seconds() * 1000
        if elapsed < 0:
            return False
        if not _non_negative_int(row["durationMs"]) or abs(elapsed - row["durationMs"]) > 0.5:
            return False
    elif row["durationMs"] is not None:
        return False
    if not _optional(row["attempts"], _positive_int):
        return False
    outcome = row["outcome"]
    if outcome not in ("success", "failure", "rejected", "cancelled", "unknown"):
        return False
    if row["errorCode"] is not None and not (isinstance(row["errorCode"], str)
                                            and SAFE_ERROR_CODE.fullmatch(row["errorCode"])):
        return False
    if not _optional(row["inputBytes"], _non_negative_int) or not _optional(row["outputBytes"], _non_negative_int):
        return False
    if not _optional(row["inputTruncated"], lambda value: type(value) is bool):
        return False
    if not _optional(row["outputTruncated"], lambda value: type(value) is bool):
        return False
    if outcome in ("cancelled", "unknown"):
        return (ended is None and row["durationMs"] is None and row["outputBytes"] is None
                and row["errorCode"] is None and row["outputTruncated"] is None)
    return ended is not None and row["outputBytes"] is not None


_VALIDATORS = {
    "model-calls.jsonl": (_valid_model_call, "callId"),
    "context.jsonl": (_valid_context, "callId"),
    "tool-calls.jsonl": (_valid_tool_call, "actionId"),
}


def _reject_constant(value):
    raise _InvalidJson(value)


def _parse_rows(text):
    if text == "":
        return [], None
    lines = text.split("\n")
    if lines[-1] == "":
        lines.pop()
    rows = []
    for line in lines:
        if line == "":
            return None, "malformed"
        try:
            value = json.loads(line, parse_constant=_reject_constant)
        except (ValueError, _InvalidJson):
            return None, "malformed"
        if not isinstance(value, dict):
            return None, "malformed"
        rows.append(value)
    return rows, None


def validate_diagnostic_file(directory: Path, name: str, expected: dict):
    """按固定文件名、普通文件与 2 MiB 上限读取并校验一份诊断 JSONL。"""
    path = directory / name
    try:
        info = os.lstat(path)
    except FileNotFoundError:
        return None, "missing"
    except OSError:
        return None, "unreadable"
    if stat.S_ISLNK(info.st_mode):
        return None, "symlink"
    if not stat.S_ISREG(info.st_mode):
        return None, "not_file"
    if info.st_size > MAX_DIAGNOSTIC_BYTES:
        return None, "oversize"
    try:
        data = path.read_bytes()
    except OSError:
        return None, "unreadable"
    if len(data) > MAX_DIAGNOSTIC_BYTES:
        return None, "oversize"
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError:
        return None, "malformed"
    rows, reason = _parse_rows(text)
    if reason is not None:
        return None, reason
    validator, primary = _VALIDATORS[name]
    seen = set()
    identity = None
    for row in rows:
        if not validator(row, expected):
            return None, "invalid"
        if expected.get("runId") is not None and row["runId"] != expected["runId"]:
            return None, "cross_run"
        if expected.get("goalId") is not None and row["goalId"] != expected["goalId"]:
            return None, "cross_run"
        key = (row["goalId"], row["runId"])
        if identity is None:
            identity = key
        elif identity != key:
            return None, "cross_run"
        if row[primary] in seen:
            return None, "duplicate"
        seen.add(row[primary])
    return rows, None


def _reject_file(path: Path):
    try:
        if stat.S_ISLNK(os.lstat(path).st_mode):
            path.unlink()
        elif path.is_file():
            path.unlink()
    except OSError:
        pass


def accept_diagnostics(directory: Path, expected: dict) -> dict:
    """校验并发布三份诊断明细；无效或缺失只标记缺口并拒绝受影响文件。"""
    statuses = {}
    for name in DIAGNOSTIC_FILES:
        rows, reason = validate_diagnostic_file(directory, name, expected)
        if reason is None:
            statuses[name] = {"status": "ok"}
            continue
        statuses[name] = {"status": "gap", "reason": reason}
        if reason != "missing":
            _reject_file(directory / name)
    return statuses


def read_diagnostic_rows(directory: Path, name: str, expected: dict):
    """读取并再次校验一份明细文件，返回 (rows, reason)；reason 为 None 表示有效。"""
    return validate_diagnostic_file(directory, name, expected)


def load_diagnostic_rows(directory: Path, name: str, expected: dict):
    """读取并再次校验已标记为有效的明细文件；无效时返回空列表。"""
    rows, reason = validate_diagnostic_file(directory, name, expected)
    return rows if reason is None else []
