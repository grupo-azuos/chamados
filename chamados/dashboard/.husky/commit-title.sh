#!/bin/sh
# Título de commit, inclusive de merge: [tipo](escopo): Mensagem
# O mesmo arquivo vive nos outros repositórios do grupo.
#   commit-title.sh title <título>          confere um título
#   commit-title.sh range <args do git log> confere todos os commits do intervalo
set -eu
PATTERN='^\[(feat|fix|refactor|test|docs|style|perf|build|ci|chore|merge)\]\([a-z0-9][a-z0-9/_.-]*\): [^[:space:]].*$'

refuse() {
  {
    echo 'Recusado: título de commit fora do padrão.'
    printf '%s\n' "$1" | sed 's/^/  /'
    echo '  formato: [tipo](escopo): Mensagem'
    echo '  merge:   git merge --no-ff -m "[tipo](escopo): Integra ..." <branch>'
  } >&2
  exit 1
}

check_title() {
  printf '%s\n' "$1" | grep -Eq "$PATTERN" || refuse "$1"
}

check_range() {
  # Falha fechada: erro do git log derruba a conferência em vez de passar em silêncio.
  titles=$(git log --format='%h %s' "$@")
  [ -n "$titles" ] || return 0
  wrong=$(printf '%s\n' "$titles" | while read -r sha title; do
    printf '%s\n' "$title" | grep -Eq "$PATTERN" || printf '%s %s\n' "$sha" "$title"
  done)
  [ -z "$wrong" ] || refuse "$wrong"
}

mode=$1
shift
case "$mode" in
  title) check_title "$1" ;;
  range) check_range "$@" ;;
  *) echo "modo desconhecido: $mode" >&2; exit 2 ;;
esac
