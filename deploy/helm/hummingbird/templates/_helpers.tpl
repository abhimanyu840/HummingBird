{{/*
Expand the name of the chart.
*/}}
{{- define "hummingbird.name" -}}
{{- default .Chart.Name .Values.nameOverride | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Create a default fully qualified app name.
*/}}
{{- define "hummingbird.fullname" -}}
{{- if .Values.fullnameOverride }}
{{- .Values.fullnameOverride | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- $name := default .Chart.Name .Values.nameOverride }}
{{- if contains $name .Release.Name }}
{{- .Release.Name | trunc 63 | trimSuffix "-" }}
{{- else }}
{{- printf "%s-%s" .Release.Name $name | trunc 63 | trimSuffix "-" }}
{{- end }}
{{- end }}
{{- end }}

{{/*
Create chart label.
*/}}
{{- define "hummingbird.chart" -}}
{{- printf "%s-%s" .Chart.Name .Chart.Version | replace "+" "_" | trunc 63 | trimSuffix "-" }}
{{- end }}

{{/*
Common labels.
*/}}
{{- define "hummingbird.labels" -}}
helm.sh/chart: {{ include "hummingbird.chart" . }}
app.kubernetes.io/managed-by: {{ .Release.Service }}
app.kubernetes.io/part-of: hummingbird
app.kubernetes.io/version: {{ .Chart.AppVersion | quote }}
hummingbird.io/profile: {{ .Values.global.profile | quote }}
hummingbird.io/platform: {{ .Values.global.platform | quote }}
{{- end }}

{{/*
Selector labels for a component.
Usage: {{ include "hummingbird.componentLabels" (dict "root" . "component" "gateway") }}
*/}}
{{- define "hummingbird.componentLabels" -}}
app.kubernetes.io/name: {{ include "hummingbird.name" .root }}
app.kubernetes.io/instance: {{ .root.Release.Name }}
app.kubernetes.io/component: {{ .component }}
{{- end }}

{{/*
Image helper supporting global.imageRegistry air-gap prefixing.
Usage: {{ include "hummingbird.image" (dict "root" . "image" .Values.gateway.image) }}
*/}}
{{- define "hummingbird.image" -}}
{{- if .root.Values.global.imageRegistry -}}
{{- printf "%s/%s:%s" (.root.Values.global.imageRegistry | trimSuffix "/") .image.repository .image.tag -}}
{{- else -}}
{{- printf "%s:%s" .image.repository .image.tag -}}
{{- end -}}
{{- end }}

{{/*
Pod securityContext helper: omits runAsUser and fsGroup when null so OpenShift restricted-v2 SCC assigns UID/GID dynamically.
*/}}
{{- define "hummingbird.podSecurityContext" -}}
runAsNonRoot: {{ .Values.podSecurityContext.runAsNonRoot }}
{{- if not (kindIs "invalid" .Values.podSecurityContext.runAsUser) }}
runAsUser: {{ .Values.podSecurityContext.runAsUser }}
{{- end }}
{{- if not (kindIs "invalid" .Values.podSecurityContext.fsGroup) }}
fsGroup: {{ .Values.podSecurityContext.fsGroup }}
{{- end }}
{{- with .Values.podSecurityContext.seccompProfile }}
seccompProfile:
  {{- toYaml . | nindent 2 }}
{{- end }}
{{- end }}

{{/*
Container securityContext helper: enforces non-privileged, read-only rootfs, drop ALL capabilities.
*/}}
{{- define "hummingbird.containerSecurityContext" -}}
allowPrivilegeEscalation: {{ .Values.containerSecurityContext.allowPrivilegeEscalation }}
readOnlyRootFilesystem: {{ .Values.containerSecurityContext.readOnlyRootFilesystem }}
{{- with .Values.containerSecurityContext.capabilities }}
capabilities:
  {{- toYaml . | nindent 2 }}
{{- end }}
{{- end }}

{{/*
Secret name helpers.
*/}}
{{- define "hummingbird.clickhouseSecretName" -}}
{{- default (printf "%s-clickhouse-auth" (include "hummingbird.fullname" .)) .Values.secrets.clickhouseSecretName -}}
{{- end }}

{{- define "hummingbird.postgresSecretName" -}}
{{- default (printf "%s-postgres-auth" (include "hummingbird.fullname" .)) .Values.secrets.postgresSecretName -}}
{{- end }}

{{- define "hummingbird.gatewayTlsSecretName" -}}
{{- default (printf "%s-gateway-tls" (include "hummingbird.fullname" .)) .Values.secrets.gatewayTlsSecretName -}}
{{- end }}

{{- define "hummingbird.seaweedfsSecretName" -}}
{{- default (printf "%s-seaweedfs-auth" (include "hummingbird.fullname" .)) .Values.secrets.seaweedfsSecretName -}}
{{- end }}

{{/*
Effective queue backend ("lite" when global.profile == "lite", otherwise component/kafka).
*/}}
{{- define "hummingbird.queueBackend" -}}
{{- if eq .Values.global.profile "lite" -}}
lite
{{- else -}}
{{ default "kafka" .Values.gateway.queueBackend }}
{{- end -}}
{{- end }}
