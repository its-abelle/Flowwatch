CREATE TABLE IF NOT EXISTS transfers (
 id text NOT NULL, operator text NOT NULL, network text NOT NULL, dataset text NOT NULL, mint text NOT NULL,
 signature text NOT NULL, outer_index int NOT NULL CHECK (outer_index >= 0), inner_index int,
 sender text, recipient text, source_account text NOT NULL, destination_account text NOT NULL,
 amount numeric(78,0) NOT NULL CHECK (amount > 0), event_time timestamptz NOT NULL,
 successful boolean NOT NULL, finalized boolean NOT NULL, provenance jsonb NOT NULL,
 PRIMARY KEY(operator,network,dataset,id),
 CHECK ((network = 'synthetic' AND provenance->>'kind' = 'synthetic') OR (network = 'mainnet-beta' AND provenance->>'kind' = 'rpc'))
);
CREATE INDEX IF NOT EXISTS transfers_funding ON transfers(operator,network,dataset,mint,recipient,event_time);
CREATE TABLE IF NOT EXISTS credits (
 operator text NOT NULL, network text NOT NULL, dataset text NOT NULL, transfer_id text NOT NULL, customer text NOT NULL,
 PRIMARY KEY(operator,network,dataset,transfer_id),
 FOREIGN KEY(operator,network,dataset,transfer_id) REFERENCES transfers(operator,network,dataset,id)
);
CREATE TABLE IF NOT EXISTS labels (
 operator text NOT NULL, network text NOT NULL, dataset text NOT NULL, account text NOT NULL,
 role text NOT NULL CHECK (role IN ('wallet','payroll','pool','vault','router')), reason text NOT NULL, source text NOT NULL,
 PRIMARY KEY(operator,network,dataset,account)
);
CREATE TABLE IF NOT EXISTS cases (
 id text PRIMARY KEY, operator text NOT NULL, network text NOT NULL, dataset text NOT NULL, mint text NOT NULL,
 source text NOT NULL, priority text NOT NULL, context text NOT NULL,
 opened_event timestamptz NOT NULL, last_event timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','dismissed','escalated')), decision_reason text,
 reviewed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS cases_active ON cases(operator,network,dataset,mint,source,opened_event,last_event);
CREATE TABLE IF NOT EXISTS case_links (
 case_id text REFERENCES cases(id), deposit_id text NOT NULL, funding_id text NOT NULL, customer text NOT NULL,
 PRIMARY KEY(case_id,deposit_id)
);
CREATE TABLE IF NOT EXISTS notifications (
 case_id text PRIMARY KEY REFERENCES cases(id), payload jsonb NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS replay_runs (
 operator text NOT NULL, network text NOT NULL, dataset text NOT NULL, mint text NOT NULL,
 as_of timestamptz NOT NULL, coverage jsonb NOT NULL, exclusions jsonb NOT NULL,
 replayed_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(operator,network,dataset,mint)
);
CREATE TABLE IF NOT EXISTS rpc_evidence (
 signature text PRIMARY KEY, network text NOT NULL CHECK(network='mainnet-beta'), retrieved_at timestamptz NOT NULL,
 endpoint text NOT NULL, raw_response text NOT NULL, analysis jsonb NOT NULL
);

ALTER TABLE cases ADD COLUMN IF NOT EXISTS source_role text CHECK (source_role IN ('wallet','payroll'));
