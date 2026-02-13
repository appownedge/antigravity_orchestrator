# Ideation: AI Protocol V2

**Branch ID**: ai_protocol_v2  
**Status**: Active  
**Created**: 2026-02-07  
**Linked Feature**: [FEAT-001](../features/FEAT-001.md)  
**Execution Lane**: Amber (Shared)

## Vision
Replace the current static strength protocol system with a dynamic, AI-driven protocol generator that adapts in real-time based on:
- HealthKit recovery metrics
- Historical performance data
- Biomechanics constraints
- Current injury status

## Problem Statement
The current V1 protocol system is deterministic and doesn't account for day-to-day variations in athlete recovery or performance capacity. This leads to suboptimal training loads and missed adaptation windows.

## Proposed Solution
Build an AI reasoning layer that:
1. Ingests live HealthKit data (HRV, sleep, activity)
2. Analyzes recent training load and fatigue markers
3. Generates a personalized protocol recommendation
4. Adjusts intensity and volume dynamically

## Implementation Nodes

### ✅ Node 1: Backend Logic (Complete)
- **Assigned Model**: Gemini 3 Pro
- **Status**: Done
- **Output**: Firestore schema v1.1 with protocol generation logic
- **Location**: `~/Ownedge_Ops_Hub/functions/protocol_v2.js`

### 🔄 Node 2: Mobile UI Integration (In Progress)
- **Assigned Model**: Gemini 3 Flash
- **Status**: Pending
- **Prompt**: 
  ```
  Generate a Protocol V2 selector UI component for Flutter:
  - Display AI-recommended protocol vs. user's historical protocol
  - Show confidence score and reasoning
  - Allow override with user feedback
  ```
- **Location**: `~/ownedge_v3/lib/screens/protocol_selector.dart`

### ⏸️ Node 3: Governance Review (Blocked)
- **Assigned Model**: Claude 4.5 Opus (Thinking Mode)
- **Status**: Blocked
- **Reason**: Requires CEO App approval for Red Lane unlock
- **Next Step**: Submit governance request with risk assessment

## Dependencies
- **Data Contract**: `contracts/data/protocol_schema_v1.1.md`
- **Control Contract**: `contracts/control/protocol_governance.md`

## Risks
- **Model Hallucination**: AI may generate unsafe training loads
- **Mitigation**: Hard-coded safety bounds (max volume, min recovery time)

## Success Criteria
- [ ] Backend generates valid protocols 95%+ of the time
- [ ] Mobile UI displays AI reasoning clearly
- [ ] Governance approval granted
- [ ] All 4 OwnEdge workspaces synced

## Terminal State
Once all nodes are complete and synced, this branch will move to **Done** and be archived.
