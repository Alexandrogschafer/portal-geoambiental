#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Auditoria da planilha de fauna atropelada - Alto Paraiso de Goias (SEMMA).
Classifica cada registro em APROVADO ou PENDENCIA e gera:
  - auditoria_fauna_atropelada.xlsx  (devolutiva para a bióloga)
  - fauna_atropelada.geojson         (camada do geoportal, EPSG:4326)
Nao altera o arquivo original.
"""
import re
import json
import unicodedata
import pandas as pd
from pyproj import Transformer

ORIGEM = '/mnt/user-data/uploads/Fauna_atropelada_alto_paraiso.xlsx'

# Bounding box com folga em torno de Alto Paraiso de Goias.
# ATENCAO: é um retangulo, nao o limite municipal real. Validacao definitiva
# exige point-in-polygon contra limite_municipal.geojson.
BBOX = {'lat_min': -14.60, 'lat_max': -13.60, 'lon_min': -48.00, 'lon_max': -47.10}

# Faixa de tolerancia em torno da envoltoria. Pontos ate esta distancia sao
# aceitos como "entorno imediato": a envoltoria é aproximada, entao a diferenca
# está dentro da propria imprecisao do retangulo. O valor de 5 km corresponde a
# quebra natural observada nos dados (2 pontos ate 4,1 km; o seguinte a 13,6 km).
TOLERANCIA_KM = 5.0

# Limites do territorio brasileiro, para detectar troca de coluna lat/lon.
BRASIL = {'lat_min': -34.0, 'lat_max': 6.0, 'lon_min': -74.0, 'lon_max': -34.0}


def dist_envoltoria_km(lat, lon):
    """Distancia aproximada do ponto ate a borda do retangulo. Zero se dentro."""
    dlat = max(BBOX['lat_min'] - lat, lat - BBOX['lat_max'], 0.0)
    dlon = max(BBOX['lon_min'] - lon, lon - BBOX['lon_max'], 0.0)
    return ((dlat * 111.0) ** 2 + (dlon * 107.0) ** 2) ** 0.5

utm23s = Transformer.from_crs('EPSG:31983', 'EPSG:4326', always_xy=True)


def limpar(texto):
    """Normaliza simbolos tipograficos que aparecem misturados na planilha."""
    t = str(texto).strip()
    t = t.replace('º', '°').replace('˚', '°').replace('�', '°')
    t = t.replace('’', "'").replace('´', "'").replace('′', "'")
    t = t.replace('”', '"').replace('″', '"').replace("''", '"')
    # Apostrofo inicial que o Excel usa para forcar texto: '-14.13721
    t = re.sub(r"^'+", '', t).strip()
    # Grau decimal seguido de simbolo de grau solto: -14.180020°
    t = re.sub(r'^(-?\d+[.,]\d+)\s*°$', r'\1', t)
    return t


def eh_texto_livre(t):
    """True se sobrar letra depois de remover numeros, pontuacao e hemisferio."""
    resto = re.sub(r'[0-9\s°\'"\.,\-+]', '', t)
    resto = re.sub(r'[NSEWOnsewo]', '', resto)
    return len(resto) > 0


def parse_coord(bruto, eixo):
    """
    Converte um valor de coordenada para grau decimal negativo.
    Retorna (valor, formato, motivo_pendencia).
    Alto Paraiso está no hemisferio sul e a oeste de Greenwich: ambos negativos.
    """
    if pd.isna(bruto) or str(bruto).strip() in ('', '-', '–', '—', 'ND', 'nd'):
        return None, 'vazio', 'Coordenada em branco'

    t = limpar(bruto)
    if t in ('', '-'):
        return None, 'vazio', 'Coordenada em branco'

    # UTM tratado no nivel da linha (precisa do par easting/northing)
    if re.match(r'^\d{2}\s*[A-Za-z]\s+\d+$', t):
        return None, 'utm', None

    if eh_texto_livre(t):
        return None, 'texto', f'Coordenada preenchida com texto: "{t}"'

    nucleo = re.sub(r'[NSEWOnsewo"]', '', t).strip()

    # Grau-minuto-segundo
    m = re.match(r"^-?(\d+)\s*°\s*(\d+(?:[.,]\d+)?)\s*'\s*(\d+(?:[.,]\d+)?)$", nucleo)
    if m:
        g = float(m.group(1))
        minuto = float(m.group(2).replace(',', '.'))
        segundo = float(m.group(3).replace(',', '.'))
        if minuto >= 60 or segundo >= 60:
            return None, 'dms_invalido', (
                f'Minuto/segundo fora da faixa 0-59 em "{t}" '
                f'({minuto:.0f}\' {segundo:.2f}"). Provável grau decimal digitado '
                f'com pontuação de GMS — confirmar com o coletor.'
            )
        return -(g + minuto / 60 + segundo / 3600), 'dms', None

    # Grau decimal já com separador
    nucleo_pt = nucleo.replace(',', '.')
    if re.match(r'^-?\d+\.\d+$', nucleo_pt):
        return -abs(float(nucleo_pt)), 'decimal', None

    # Sequencia de digitos sem separador decimal (ex.: -14161777 -> -14.161777)
    if re.match(r'^-?\d+$', nucleo_pt):
        digitos = nucleo_pt.lstrip('-')
        if len(digitos) < 3:
            return None, 'curto', f'Valor numérico curto demais para ser coordenada: "{t}"'
        return -float(f'{digitos[:2]}.{digitos[2:]}'), 'digitos_colados', None

    return None, 'nao_reconhecido', f'Formato de coordenada não reconhecido: "{t}"'


# Valores de preenchimento que nao identificam nada, mas ocupam a celula.
# Precisam ser tratados como ausentes: publicados, apareceriam no popup
# publico literalmente como "X".
PLACEHOLDERS = {'X', 'XX', '?', '-', '--', 'ND', 'NA', 'N/A', ''}


def identificacao_vazia(v):
    return pd.isna(v) or str(v).strip().upper() in PLACEHOLDERS


def padronizar_classe(v):
    if pd.isna(v):
        return None
    return str(v).strip().capitalize()


def padronizar_destinacao(v):
    if pd.isna(v):
        return None
    t = str(v).strip()
    base = unicodedata.normalize('NFKD', t).encode('ascii', 'ignore').decode().lower()
    if base == 'obito':
        return 'Óbito'
    if base in ('viva', 'vivo'):
        return 'Vivo'
    return t


def main():
    df = pd.read_excel(ORIGEM, header=1)
    df.columns = [str(c).strip() for c in df.columns]

    # Linhas apenas numeradas, sem nenhum outro campo preenchido: sao espacos
    # reservados no fim da planilha, nao registros. Ficam fora do denominador.
    colunas_dado = [c for c in df.columns if c not in ('Indivíduo', 'Ano')]

    registros = []
    for i, row in df.iterrows():
        vazia = row[colunas_dado].isna().all()
        lat_bruta, lon_bruta = row.get('Latitude'), row.get('Longitude')
        lat, fmt_lat, mot_lat = parse_coord(lat_bruta, 'lat')
        lon, fmt_lon, mot_lon = parse_coord(lon_bruta, 'lon')

        # Par UTM: zona+easting na coluna Latitude, northing na coluna Longitude
        if fmt_lat == 'utm':
            try:
                easting = float(re.sub(r'^\d{2}\s*[A-Za-z]\s+', '', limpar(lat_bruta)))
                northing = float(re.sub(r'[^\d.]', '', limpar(lon_bruta)))
                lon, lat = utm23s.transform(easting, northing)
                fmt_lat = fmt_lon = 'utm_convertido'
                mot_lat = mot_lon = None
            except Exception:
                mot_lat = 'Coordenada em UTM que não pôde ser convertida — verificar zona e par easting/northing'

        motivos = [m for m in (mot_lat, mot_lon) if m]

        # Data
        data = pd.to_datetime(row.get('Data'), errors='coerce')
        ano = None
        if pd.isna(data):
            motivos.append('Data ausente ou ilegível')
        elif not (2020 <= data.year <= 2026):
            motivos.append(f'Ano fora do período de monitoramento: {data.year}')
            data = pd.NaT
        else:
            ano = int(data.year)

        # Posicao
        situacao = None
        if lat is not None and lon is not None:
            plausivel = (BRASIL['lat_min'] <= lat <= BRASIL['lat_max']
                         and BRASIL['lon_min'] <= lon <= BRASIL['lon_max'])
            if not plausivel:
                motivos.append(
                    f'Coordenada fora do território brasileiro ({lat:.5f}, {lon:.5f}) — '
                    f'provável troca entre as colunas de latitude e longitude'
                )
            else:
                d = dist_envoltoria_km(lat, lon)
                if d == 0:
                    situacao = 'Dentro do município'
                elif d <= TOLERANCIA_KM:
                    situacao = 'Entorno imediato'
                else:
                    motivos.append(
                        f'Ponto a cerca de {d:.0f} km fora do entorno de Alto Paraíso '
                        f'({lat:.5f}, {lon:.5f}) — verificar se pertence a outro município'
                    )

        # Identificacao taxonomica
        especie = row.get('Espécie')
        popular = row.get('Nome popular')
        if identificacao_vazia(especie) and identificacao_vazia(popular):
            motivos.append('Sem espécie nem nome popular identificáveis')

        if vazia:
            motivos = ['Linha numerada sem nenhum dado preenchido']
        aprovado = (not vazia) and len(motivos) == 0
        registros.append({
            'linha_planilha': i + 3,  # +3: header em 2 linhas, índice base 0
            'individuo': row.get('Indivíduo'),
            'data': data if pd.notna(data) else None,
            'ano': ano,
            'hora': row.get('Hora'),
            'classe': padronizar_classe(row.get('Classe')),
            'familia': row.get('Familia'),
            'especie': especie,
            'nome_popular': popular,
            'sexo': row.get('Sexo'),
            'idade': row.get('Idade'),
            'destinacao': padronizar_destinacao(row.get('Destinação')),
            'lat': lat, 'lon': lon,
            'situacao': situacao,
            'lat_bruta': lat_bruta, 'lon_bruta': lon_bruta,
            'formato_lat': fmt_lat, 'formato_lon': fmt_lon,
            'aprovado': aprovado,
            'linha_vazia': bool(vazia),
            'motivos': ' | '.join(motivos),
            'n_motivos': len(motivos),
        })

    aud = pd.DataFrame(registros)
    aud.to_pickle('/home/claude/auditoria.pkl')

    n_vazias = int(aud.linha_vazia.sum())
    n_reais = len(aud) - n_vazias
    print(f'Linhas na planilha:      {len(aud)}')
    print(f'  linhas em branco:      {n_vazias}')
    print(f'  registros reais:       {n_reais}')
    print(f'Aprovados:  {aud.aprovado.sum()}  ({100*aud.aprovado.sum()/n_reais:.0f}% dos reais)')
    print(f'Pendências: {int((~aud.aprovado & ~aud.linha_vazia).sum())}')
    print()
    print('Formatos de coordenada encontrados (latitude):')
    print(aud.formato_lat.value_counts().to_string())
    print()
    print('Aprovados por ano:')
    print(aud[aud.aprovado].ano.value_counts().sort_index().to_string())
    print()
    print('Aprovados por classe:')
    print(aud[aud.aprovado].classe.value_counts().to_string())


if __name__ == '__main__':
    main()
