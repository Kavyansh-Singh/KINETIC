from app import RectRegion, _inside

def test_normalized_region_membership():
    region = RectRegion(x=0.1, y=0.2, width=0.5, height=0.5)
    assert _inside(0.3, 0.4, region)
    assert not _inside(0.05, 0.4, region)
    assert not _inside(0.3, 0.9, region)
