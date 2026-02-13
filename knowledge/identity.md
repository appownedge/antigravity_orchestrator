# Antigravity Orchestrator: Control Tower

## Mission
**Meta-workspace** for tracking, coordinating, and orchestrating development across the entire OwnEdge ecosystem and isolated projects. Prevents context fragmentation and ensures architectural consistency.

## Responsibilities
- **Workspace Registry**: Maintain identity and status for all tracked workspaces
- **Feature Tracking**: Cross-workspace feature status, dependencies, and sync matrix
- **Agent Routing**: Model assignment logic and execution lane management
- **Knowledge Vault**: Centralized architectural memory and decision history
- **Ideation Hub**: Structured brainstorming that compiles into execution

## Anti-Patterns (What We Do NOT Do)
- Execute code or build applications directly (→ Individual workspaces)
- Store workspace-specific implementation details (→ Each workspace's own knowledge/)
- Replace workspace-level documentation (→ Complement, don't duplicate)
- Automate without validation (Manual first, automate later)

## Tracked Workspaces

### OwnEdge Ecosystem (Interconnected)
1. **OwnEdge V3** (`~/ownedge_v3`): AI strength app for footballers
2. **OwnEdge Ops Hub** (`~/Ownedge_Ops_Hub`): Backend ops and data assessment
3. **OwnEdge CEO** (`~/ownedge_ceo`): Strategic command center
4. **OwnEdge Website V3** (`~/ownedge_website_v3`): Public web portal

### Isolated Projects
5. **Aberdeen Directors Hub** (`~/aberdeen_directors_hub`): Elite director communications platform

## External Dependencies
- **AI Models**: Gemini 3 (Flash/Pro), Claude 4.5 (Sonnet/Opus), GPT-5.2 Codex
- **Antigravity Platform**: Conversation history, Knowledge Items, persistent context

## Downstream Consumers
- All 5 tracked workspaces consume routing rules, feature status, and architectural decisions from this Control Tower
