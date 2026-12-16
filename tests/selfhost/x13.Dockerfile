ARG BASE=crema-fox:ci
FROM ${BASE}
USER root
ARG X13_MIGRATION
COPY --chmod=0644 fixtures/x13_${X13_MIGRATION}.sql /tmp/probe.sql
RUN cd /app/server/dist/migrations && set -- *.sql && \
    mv /tmp/probe.sql "$(printf '%04d_x13_%s.sql' "$(($# + 1))" "$X13_MIGRATION")"
USER node
