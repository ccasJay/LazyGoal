"""从本地已提交事件生成 Harbor Viewer 的 ATIF 轨迹。"""

import json
import os
from tempfile import TemporaryDirectory
from pathlib import Path

from harbor.models.trajectories import Trajectory


def export_trajectory(directory, instruction, summary, commit):
    steps = [{"step_id": 1, "source": "user", "message": instruction}]
    actions = {}
    pending = []
    model_step = None
    with (directory / "trajectory.jsonl").open() as stream:
        for line in stream:
            event = json.loads(line)
            payload = event["payload"]
            kind = event["eventType"]
            step = {"step_id": len(steps) + 1, "source": "agent", "timestamp": event["occurredAt"],
                    "extra": {"sequence": event["sequence"]}}
            if kind == "model_response_received":
                model_step = step
                message = payload["message"]
                blocks = message.get("blocks", [])
                step["message"] = message.get("content", "".join(b["text"] for b in blocks if b["type"] == "text"))
                step["extra"]["modelCallId"] = payload["modelCallId"]
                calls = message.get("toolCalls", [b for b in blocks if b["type"] == "tool_call"])
                pending = [{"function_name": c["toolId"], "tool_call_id": c["callId"],
                            "arguments": json.loads(c["argumentsJson"])} for c in calls]
                if pending:
                    step["tool_calls"] = pending.copy()
                steps.append(step)
            elif kind == "action_staged":
                action = payload["action"]
                match = next((c for c in pending if c["function_name"] == action["toolId"]
                              and c["arguments"] == action["input"]), None)
                if match and model_step is not None:
                    pending.remove(match)
                    actions[action["actionId"]] = (model_step, match["tool_call_id"])
                else:
                    step.update(message="", llm_call_count=0, tool_calls=[{
                        "tool_call_id": action["actionId"], "function_name": action["toolId"],
                        "arguments": action["input"]}])
                    steps.append(step)
                    actions[action["actionId"]] = (step, action["actionId"])
            elif kind == "observation_recorded" and payload["actionId"] in actions:
                target, call_id = actions.pop(payload["actionId"])
                results = target.setdefault("observation", {"results": []})["results"]
                results.append({"source_call_id": call_id, "content": json.dumps(payload["observation"],
                                                                                ensure_ascii=False)})
    trajectory = Trajectory.model_validate({
        "session_id": summary["runId"], "agent": {"name": "LazyGoal", "version": commit,
                                                 "model_name": summary["model"]},
        "steps": steps, "extra": {"status": summary["status"], "reason": summary["reason"]},
    })
    with TemporaryDirectory(dir=directory) as tmp:
        path = Path(tmp) / "trajectory.json"
        path.write_text(trajectory.model_dump_json(exclude_none=True), encoding="utf-8")
        path.chmod(0o600)
        os.replace(path, directory / "trajectory.json")
