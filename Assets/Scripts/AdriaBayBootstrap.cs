using System;
using UnityEngine;

/// <summary>
/// Runtime-generated ADRIA BAY world blockout.
/// Import this file into a Unity project and press Play: the world bootstraps itself.
/// The focus is coherent geography and readable districts, not final art yet.
/// </summary>
public class AdriaBayBootstrap : MonoBehaviour
{
    private const float MainRadiusX = 520f;
    private const float MainRadiusZ = 330f;
    private const float SeaSize = 2400f;
    private const float SeaLevel = 0f;

    private Material seaMat;
    private Material landMat;
    private Material roadMat;
    private Material promenadeMat;
    private Material sandMat;
    private Material stoneMat;
    private Material roofMat;
    private Material modernMat;
    private Material glassMat;
    private Material villaMat;
    private Material woodMat;
    private Material pineMat;
    private Material trunkMat;
    private System.Random random;

    [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
    private static void EnsureWorldExists()
    {
        if (UnityEngine.Object.FindObjectOfType<AdriaBayBootstrap>() != null)
            return;

        GameObject root = new GameObject("ADRIA BAY - World Bootstrap");
        root.AddComponent<AdriaBayBootstrap>();
    }

    private void Start()
    {
        random = new System.Random(2712);
        CreateMaterials();
        CreateSea();

        CreateLandMass("Mainland - Dalmatian Coast", Vector3.zero,
            MainRadiusX, MainRadiusZ, 0.37f, true);
        CreateLandMass("West Island", new Vector3(-665f, 0f, 175f),
            125f, 82f, 1.2f, false);
        CreateLandMass("East Island", new Vector3(690f, 0f, 205f),
            175f, 102f, 2.4f, false);
        CreateLandMass("South Island", new Vector3(420f, 0f, -585f),
            128f, 86f, 0.8f, false);

        CreateRoadNetwork();
        CreateBeachesAndPromenade();
        CreateDistricts();
        CreateMarina();
        CreateHillVegetation();
        SetupLightingAndCamera();
    }

    private void CreateMaterials()
    {
        seaMat = MakeMaterial(new Color(0.035f, 0.31f, 0.37f), 0.18f, 0.65f);
        landMat = MakeMaterial(new Color(0.48f, 0.56f, 0.37f));
        roadMat = MakeMaterial(new Color(0.19f, 0.21f, 0.20f));
        promenadeMat = MakeMaterial(new Color(0.66f, 0.62f, 0.53f));
        sandMat = MakeMaterial(new Color(0.78f, 0.69f, 0.52f));
        stoneMat = MakeMaterial(new Color(0.77f, 0.70f, 0.58f));
        roofMat = MakeMaterial(new Color(0.47f, 0.20f, 0.14f));
        modernMat = MakeMaterial(new Color(0.70f, 0.75f, 0.74f));
        glassMat = MakeMaterial(new Color(0.16f, 0.35f, 0.40f), 0.35f, 0.72f);
        villaMat = MakeMaterial(new Color(0.88f, 0.83f, 0.72f));
        woodMat = MakeMaterial(new Color(0.39f, 0.26f, 0.16f));
        pineMat = MakeMaterial(new Color(0.10f, 0.25f, 0.18f));
        trunkMat = MakeMaterial(new Color(0.30f, 0.20f, 0.12f));
    }

    private Material MakeMaterial(Color color, float metallic = 0f, float smoothness = 0.25f)
    {
        Shader shader = Shader.Find("Universal Render Pipeline/Lit");
        if (shader == null) shader = Shader.Find("Standard");
        if (shader == null) shader = Shader.Find("Unlit/Color");

        Material material = new Material(shader);
        if (material.HasProperty("_BaseColor")) material.SetColor("_BaseColor", color);
        if (material.HasProperty("_Color")) material.SetColor("_Color", color);
        if (material.HasProperty("_Metallic")) material.SetFloat("_Metallic", metallic);
        if (material.HasProperty("_Smoothness")) material.SetFloat("_Smoothness", smoothness);
        return material;
    }

    private void CreateSea()
    {
        GameObject sea = GameObject.CreatePrimitive(PrimitiveType.Plane);
        sea.name = "Adriatic Sea";
        sea.transform.SetParent(transform, true);
        sea.transform.position = new Vector3(0f, SeaLevel, 0f);
        sea.transform.localScale = new Vector3(SeaSize / 10f, 1f, SeaSize / 10f);
        sea.GetComponent<Renderer>().sharedMaterial = seaMat;
    }

    private void CreateLandMass(string landName, Vector3 center, float radiusX,
        float radiusZ, float seed, bool isMainland)
    {
        const int segments = 112;
        const int rings = 20;
        Vector3[] vertices = new Vector3[1 + segments * rings];
        Vector2[] uv = new Vector2[vertices.Length];
        int[] triangles = new int[segments * 3 + segments * (rings - 1) * 6];

        vertices[0] = new Vector3(0f,
            SampleIslandHeight(0f, 0f, radiusX, radiusZ, seed, isMainland), 0f);
        uv[0] = new Vector2(0.5f, 0.5f);

        for (int ring = 1; ring <= rings; ring++)
        {
            float radius = (float)ring / rings;
            for (int i = 0; i < segments; i++)
            {
                float angle = i * Mathf.PI * 2f / segments;
                float shoreline = ShorelineVariation(angle, seed);
                float x = Mathf.Cos(angle) * radiusX * radius * shoreline;
                float z = Mathf.Sin(angle) * radiusZ * radius * shoreline;
                float y = SampleIslandHeight(x, z, radiusX, radiusZ, seed, isMainland);

                int vertexIndex = 1 + (ring - 1) * segments + i;
                vertices[vertexIndex] = new Vector3(x, y, z);
                uv[vertexIndex] = new Vector2(0.5f + x / (radiusX * 2f),
                                              0.5f + z / (radiusZ * 2f));
            }
        }

        int index = 0;
        for (int i = 0; i < segments; i++)
        {
            int a = 1 + i;
            int b = 1 + (i + 1) % segments;
            triangles[index++] = 0;
            triangles[index++] = b;
            triangles[index++] = a;
        }

        for (int ring = 1; ring < rings; ring++)
        {
            int inner = 1 + (ring - 1) * segments;
            int outer = 1 + ring * segments;
            for (int i = 0; i < segments; i++)
            {
                int next = (i + 1) % segments;
                int a = inner + i;
                int b = inner + next;
                int c = outer + i;
                int d = outer + next;

                triangles[index++] = a;
                triangles[index++] = b;
                triangles[index++] = c;
                triangles[index++] = b;
                triangles[index++] = d;
                triangles[index++] = c;
            }
        }

        Mesh mesh = new Mesh();
        mesh.name = landName + " mesh";
        mesh.vertices = vertices;
        mesh.uv = uv;
        mesh.triangles = triangles;
        mesh.RecalculateNormals();
        mesh.RecalculateBounds();

        GameObject land = new GameObject(landName);
        land.transform.SetParent(transform, true);
        land.transform.position = center;

        MeshFilter filter = land.AddComponent<MeshFilter>();
        filter.sharedMesh = mesh;
        MeshRenderer renderer = land.AddComponent<MeshRenderer>();
        renderer.sharedMaterial = landMat;
        MeshCollider collider = land.AddComponent<MeshCollider>();
        collider.sharedMesh = mesh;
    }

    private float ShorelineVariation(float angle, float seed)
    {
        return 1f
            + 0.045f * Mathf.Sin(angle * 5f + seed)
            + 0.026f * Mathf.Cos(angle * 9f - seed * 1.7f)
            + 0.014f * Mathf.Sin(angle * 13f + seed * 0.6f);
    }

    private float SampleIslandHeight(float x, float z, float radiusX,
        float radiusZ, float seed, bool isMainland)
    {
        float nx = x / radiusX;
        float nz = z / radiusZ;
        float angle = Mathf.Atan2(nz, nx);
        float radius = Mathf.Sqrt(nx * nx + nz * nz) /
                       ShorelineVariation(angle, seed);

        float baseHeight;
        if (isMainland)
        {
            float westHill = 17f * Mathf.Exp(-(
                Mathf.Pow((x + 185f) / 155f, 2f) +
                Mathf.Pow((z - 95f) / 135f, 2f)));
            float eastHill = 13f * Mathf.Exp(-(
                Mathf.Pow((x - 225f) / 145f, 2f) +
                Mathf.Pow((z - 45f) / 170f, 2f)));
            float gentleNoise = 0.8f * Mathf.Sin(x * 0.014f) *
                                Mathf.Cos(z * 0.017f);
            baseHeight = 7.5f + westHill + eastHill + gentleNoise;
        }
        else
        {
            baseHeight = 4.5f + 5.5f *
                Mathf.Exp(-((x * x) / 18000f + (z * z) / 14000f));
        }

        float coastBlend = Mathf.SmoothStep(0.70f, 1f, radius);
        return Mathf.Lerp(baseHeight, SeaLevel - 1.4f, coastBlend);
    }

    private float SampleMainlandHeight(float x, float z)
    {
        return SampleIslandHeight(x, z, MainRadiusX, MainRadiusZ, 0.37f, true);
    }

    private void CreateRoadNetwork()
    {
        CreateRibbon("Coastal Ring Road", new[]
        {
            new Vector3(-420f, 0f, -75f), new Vector3(-350f, 0f, -165f),
            new Vector3(-230f, 0f, -215f), new Vector3(-80f, 0f, -220f),
            new Vector3(90f, 0f, -195f), new Vector3(255f, 0f, -125f),
            new Vector3(370f, 0f, -20f), new Vector3(360f, 0f, 105f),
            new Vector3(255f, 0f, 185f), new Vector3(95f, 0f, 235f),
            new Vector3(-85f, 0f, 235f), new Vector3(-255f, 0f, 175f),
            new Vector3(-385f, 0f, 65f), new Vector3(-420f, 0f, -75f)
        }, 11f, roadMat, 0.45f, true);

        CreateRibbon("Central Boulevard", new[]
        {
            new Vector3(-115f, 0f, -205f), new Vector3(-85f, 0f, -125f),
            new Vector3(-35f, 0f, -35f), new Vector3(20f, 0f, 55f),
            new Vector3(78f, 0f, 165f)
        }, 15f, roadMat, 0.55f, true);

        CreateRibbon("North Hillside Road", new[]
        {
            new Vector3(-275f, 0f, 135f), new Vector3(-195f, 0f, 210f),
            new Vector3(-65f, 0f, 255f), new Vector3(80f, 0f, 255f),
            new Vector3(205f, 0f, 205f), new Vector3(275f, 0f, 135f)
        }, 8f, roadMat, 0.4f, true);
    }

    private void CreateRibbon(string ribbonName, Vector3[] points, float width,
        Material material, float heightOffset, bool addCollider)
    {
        if (points == null || points.Length < 2) return;

        int stepsPerSegment = 12;
        int segmentCount = (points.Length - 1) * stepsPerSegment;
        Vector3[] vertices = new Vector3[(segmentCount + 1) * 2];
        Vector2[] uv = new Vector2[vertices.Length];
        int[] triangles = new int[segmentCount * 6];

        for (int i = 0; i <= segmentCount; i++)
        {
            float t = (float)i / segmentCount;
            Vector3 point = CatmullRom(points, t);
            Vector3 before = CatmullRom(points, Mathf.Max(0f, t - 0.002f));
            Vector3 after = CatmullRom(points, Mathf.Min(1f, t + 0.002f));
            Vector3 tangent = (after - before).normalized;
            if (tangent.sqrMagnitude < 0.001f) tangent = Vector3.forward;

            float groundHeight = SampleMainlandHeight(point.x, point.z);
            point.y = Mathf.Max(SeaLevel + 0.2f, groundHeight + heightOffset);
            Vector3 side = Vector3.Cross(Vector3.up, tangent).normalized;

            vertices[i * 2] = point + side * (width * 0.5f);
            vertices[i * 2 + 1] = point - side * (width * 0.5f);
            uv[i * 2] = new Vector2(0f, t * 8f);
            uv[i * 2 + 1] = new Vector2(1f, t * 8f);
        }

        int tri = 0;
        for (int i = 0; i < segmentCount; i++)
        {
            int a = i * 2;
            int b = a + 1;
            int c = a + 2;
            int d = a + 3;
            triangles[tri++] = a;
            triangles[tri++] = b;
            triangles[tri++] = c;
            triangles[tri++] = c;
            triangles[tri++] = b;
            triangles[tri++] = d;
        }

        Mesh mesh = new Mesh();
        mesh.name = ribbonName + " mesh";
        mesh.vertices = vertices;
        mesh.uv = uv;
        mesh.triangles = triangles;
        mesh.RecalculateNormals();
        mesh.RecalculateBounds();

        GameObject ribbon = new GameObject(ribbonName);
        ribbon.transform.SetParent(transform, true);
        MeshFilter filter = ribbon.AddComponent<MeshFilter>();
        filter.sharedMesh = mesh;
        MeshRenderer renderer = ribbon.AddComponent<MeshRenderer>();
        renderer.sharedMaterial = material;
        if (addCollider)
        {
            MeshCollider collider = ribbon.AddComponent<MeshCollider>();
            collider.sharedMesh = mesh;
        }
    }

    private Vector3 CatmullRom(Vector3[] points, float t)
    {
        float scaled = t * (points.Length - 1);
        int segment = Mathf.Min(Mathf.FloorToInt(scaled), points.Length - 2);
        float localT = scaled - segment;

        Vector3 p0 = points[Mathf.Max(0, segment - 1)];
        Vector3 p1 = points[segment];
        Vector3 p2 = points[segment + 1];
        Vector3 p3 = points[Mathf.Min(points.Length - 1, segment + 2)];

        float t2 = localT * localT;
        float t3 = t2 * localT;
        return 0.5f * ((2f * p1) + (-p0 + p2) * localT +
            (2f * p0 - 5f * p1 + 4f * p2 - p3) * t2 +
            (-p0 + 3f * p1 - 3f * p2 + p3) * t3);
    }

    private void CreateBeachesAndPromenade()
    {
        CreateRibbon("Vodice Sand Beach", new[]
        {
            new Vector3(-390f, 0f, -95f), new Vector3(-345f, 0f, -145f),
            new Vector3(-290f, 0f, -180f), new Vector3(-230f, 0f, -195f)
        }, 22f, sandMat, 0.18f, false);

        CreateRibbon("Hidden Cove Beach", new[]
        {
            new Vector3(285f, 0f, -145f), new Vector3(335f, 0f, -115f),
            new Vector3(365f, 0f, -65f)
        }, 18f, sandMat, 0.16f, false);

        CreateRibbon("Seafront Promenade", new[]
        {
            new Vector3(-395f, 0f, -82f), new Vector3(-345f, 0f, -128f),
            new Vector3(-280f, 0f, -158f), new Vector3(-215f, 0f, -170f)
        }, 6f, promenadeMat, 0.62f, true);
    }

    private void CreateDistricts()
    {
        CreateOldTown();
        CreateModernCity();
        CreateVodiceTown();
        CreateTribunjVillage();
        CreateLuxuryCove();
    }

    private void CreateOldTown()
    {
        Vector2[] positions =
        {
            new Vector2(-105f, 28f), new Vector2(-75f, 105f),
            new Vector2(-25f, 125f), new Vector2(35f, 118f),
            new Vector2(92f, 70f), new Vector2(88f, 8f),
            new Vector2(38f, -34f), new Vector2(-48f, -25f),
            new Vector2(-128f, 75f), new Vector2(145f, 35f)
        };

        for (int i = 0; i < positions.Length; i++)
        {
            float width = 17f + (float)random.NextDouble() * 7f;
            float depth = 16f + (float)random.NextDouble() * 7f;
            float height = 10f + (float)random.NextDouble() * 8f;
            CreateBuilding("Old Town Limestone House " + (i + 1),
                positions[i].x, positions[i].y, width, depth, height, true, false);
        }

        CreateGroundPad("Old Town Main Square", new Vector3(0f, 0f, 48f),
            new Vector3(54f, 0.5f, 42f), promenadeMat, 0.08f);
        CreateBuilding("Old Town Bell Tower", -8f, 86f, 13f, 13f, 28f, true, false);
    }

    private void CreateModernCity()
    {
        Vector3[] buildings =
        {
            new Vector3(145f, 0f, -20f), new Vector3(205f, 0f, -35f),
            new Vector3(255f, 0f, 10f), new Vector3(145f, 0f, -95f),
            new Vector3(215f, 0f, -115f), new Vector3(285f, 0f, -65f)
        };

        for (int i = 0; i < buildings.Length; i++)
        {
            float height = i % 2 == 0 ? 34f : 23f;
            CreateBuilding("Modern City Apartment " + (i + 1),
                buildings[i].x, buildings[i].z, 27f, 22f, height, false, true);
        }
    }

    private void CreateVodiceTown()
    {
        Vector3[] buildings =
        {
            new Vector3(-320f, 0f, -60f), new Vector3(-275f, 0f, -85f),
            new Vector3(-225f, 0f, -100f), new Vector3(-300f, 0f, -205f),
            new Vector3(-245f, 0f, -225f)
        };

        for (int i = 0; i < buildings.Length; i++)
        {
            CreateBuilding("Vodice Style Coastal Hotel " + (i + 1),
                buildings[i].x, buildings[i].z, 28f, 21f,
                i == 0 ? 23f : 17f, false, i % 2 == 0);
        }
    }

    private void CreateTribunjVillage()
    {
        Vector3[] houses =
        {
            new Vector3(225f, 0f, 115f), new Vector3(275f, 0f, 155f),
            new Vector3(320f, 0f, 115f), new Vector3(275f, 0f, 75f),
            new Vector3(345f, 0f, 65f), new Vector3(205f, 0f, 165f),
            new Vector3(325f, 0f, 175f)
        };

        for (int i = 0; i < houses.Length; i++)
        {
            CreateBuilding("Tribunj Style Stone House " + (i + 1),
                houses[i].x, houses[i].z, 17f, 16f,
                8f + (float)random.NextDouble() * 5f, true, false);
        }
    }

    private void CreateLuxuryCove()
    {
        Vector3[] villas =
        {
            new Vector3(270f, 0f, -185f), new Vector3(330f, 0f, -155f),
            new Vector3(375f, 0f, -105f), new Vector3(300f, 0f, -45f)
        };

        for (int i = 0; i < villas.Length; i++)
        {
            CreateBuilding("Luxury Coastal Villa " + (i + 1),
                villas[i].x, villas[i].z, 29f, 25f, 9f, false, false, true);
        }
    }

    private void CreateBuilding(string buildingName, float x, float z,
        float width, float depth, float height, bool traditional,
        bool glassFront, bool luxury = false)
    {
        float ground = SampleMainlandHeight(x, z);
        Material wall = traditional ? stoneMat : (luxury ? villaMat : modernMat);

        GameObject body = GameObject.CreatePrimitive(PrimitiveType.Cube);
        body.name = buildingName;
        body.transform.SetParent(transform, true);
        body.transform.position = new Vector3(x, ground + height * 0.5f, z);
        body.transform.localScale = new Vector3(width, height, depth);
        body.GetComponent<Renderer>().sharedMaterial = wall;

        GameObject roof = GameObject.CreatePrimitive(PrimitiveType.Cube);
        roof.name = buildingName + " roof";
        roof.transform.SetParent(transform, true);
        roof.transform.position = new Vector3(x, ground + height + 0.6f, z);
        roof.transform.localScale = new Vector3(width + 1.2f,
            traditional ? 1.3f : 0.8f, depth + 1.2f);
        roof.GetComponent<Renderer>().sharedMaterial = traditional ? roofMat : wall;

        int floors = Mathf.Max(1, Mathf.RoundToInt(height / 4.2f));
        int windowsPerFloor = Mathf.Max(2, Mathf.FloorToInt(width / 5f));
        for (int floor = 0; floor < floors; floor++)
        {
            float windowY = ground + 2.1f + floor * 4.1f;
            for (int window = 0; window < windowsPerFloor; window++)
            {
                float windowX = x - width * 0.36f +
                    window * (width * 0.72f / Mathf.Max(1, windowsPerFloor - 1));
                CreateWindow(buildingName + " window",
                    new Vector3(windowX, windowY, z + depth * 0.5f + 0.08f),
                    glassFront || luxury ? glassMat : glassMat);
            }
        }
    }

    private void CreateWindow(string windowName, Vector3 position, Material material)
    {
        GameObject window = GameObject.CreatePrimitive(PrimitiveType.Cube);
        window.name = windowName;
        window.transform.SetParent(transform, true);
        window.transform.position = position;
        window.transform.localScale = new Vector3(1.7f, 2.1f, 0.12f);
        window.GetComponent<Renderer>().sharedMaterial = material;
        Collider windowCollider = window.GetComponent<Collider>();
        if (windowCollider != null) Destroy(windowCollider);
    }

    private void CreateGroundPad(string padName, Vector3 center, Vector3 size,
        Material material, float heightOffset)
    {
        float ground = SampleMainlandHeight(center.x, center.z);
        GameObject pad = GameObject.CreatePrimitive(PrimitiveType.Cube);
        pad.name = padName;
        pad.transform.SetParent(transform, true);
        pad.transform.position = new Vector3(center.x,
            ground + size.y * 0.5f + heightOffset, center.z);
        pad.transform.localScale = size;
        pad.GetComponent<Renderer>().sharedMaterial = material;
    }

    private void CreateMarina()
    {
        CreatePier("Main Marina Pier", 125f, -285f, 15f, 100f);
        CreatePier("East Marina Pier", 175f, -285f, 13f, 88f);
        CreatePier("Outer Marina Pier", 225f, -285f, 12f, 74f);

        CreateGroundPad("Marina Boardwalk", new Vector3(175f, 0f, -268f),
            new Vector3(120f, 1f, 20f), woodMat, 0.08f);
    }

    private void CreatePier(string pierName, float x, float startZ,
        float width, float length)
    {
        GameObject pier = GameObject.CreatePrimitive(PrimitiveType.Cube);
        pier.name = pierName;
        pier.transform.SetParent(transform, true);
        pier.transform.position = new Vector3(x, 0.8f, startZ - length * 0.5f);
        pier.transform.localScale = new Vector3(width, 1.1f, length);
        pier.GetComponent<Renderer>().sharedMaterial = woodMat;

        int posts = Mathf.Max(3, Mathf.RoundToInt(length / 18f));
        for (int i = 0; i < posts; i++)
        {
            float z = startZ - i * (length / (posts - 1));
            CreateDockPost(new Vector3(x - width * 0.42f, -0.4f, z));
            CreateDockPost(new Vector3(x + width * 0.42f, -0.4f, z));
        }
    }

    private void CreateDockPost(Vector3 position)
    {
        GameObject post = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
        post.name = "Marina Mooring Post";
        post.transform.SetParent(transform, true);
        post.transform.position = position;
        post.transform.localScale = new Vector3(0.55f, 1.6f, 0.55f);
        post.GetComponent<Renderer>().sharedMaterial = trunkMat;
    }

    private void CreateHillVegetation()
    {
        Vector2[] treeZones =
        {
            new Vector2(-390f, 165f), new Vector2(-325f, 225f),
            new Vector2(-210f, 270f), new Vector2(-70f, 285f),
            new Vector2(70f, 285f), new Vector2(185f, 255f),
            new Vector2(385f, 135f), new Vector2(420f, 40f),
            new Vector2(-420f, 20f), new Vector2(-395f, -15f),
            new Vector2(385f, -15f), new Vector2(390f, -190f)
        };

        for (int zone = 0; zone < treeZones.Length; zone++)
        {
            for (int i = 0; i < 4; i++)
            {
                float x = treeZones[zone].x + (float)(random.NextDouble() * 34f - 17f);
                float z = treeZones[zone].y + (float)(random.NextDouble() * 34f - 17f);
                if (Mathf.Abs(x) < 150f && z > -80f && z < 150f) continue;
                if (SampleMainlandHeight(x, z) < 0.8f) continue;
                CreatePineTree(x, z, 0.8f + (float)random.NextDouble() * 0.5f);
            }
        }
    }

    private void CreatePineTree(float x, float z, float scale)
    {
        float ground = SampleMainlandHeight(x, z);

        GameObject trunk = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
        trunk.name = "Mediterranean Pine Trunk";
        trunk.transform.SetParent(transform, true);
        trunk.transform.position = new Vector3(x, ground + 2.3f * scale, z);
        trunk.transform.localScale = new Vector3(0.55f * scale, 2.3f * scale, 0.55f * scale);
        trunk.GetComponent<Renderer>().sharedMaterial = trunkMat;

        GameObject crown = GameObject.CreatePrimitive(PrimitiveType.Sphere);
        crown.name = "Mediterranean Pine Canopy";
        crown.transform.SetParent(transform, true);
        crown.transform.position = new Vector3(x, ground + 5.2f * scale, z);
        crown.transform.localScale = new Vector3(3.5f * scale, 5.3f * scale, 3.5f * scale);
        crown.GetComponent<Renderer>().sharedMaterial = pineMat;
        Collider crownCollider = crown.GetComponent<Collider>();
        if (crownCollider != null) Destroy(crownCollider);
    }

    private void SetupLightingAndCamera()
    {
        RenderSettings.ambientLight = new Color(0.58f, 0.62f, 0.66f);
        RenderSettings.fog = true;
        RenderSettings.fogColor = new Color(0.68f, 0.75f, 0.77f);
        RenderSettings.fogMode = FogMode.Linear;
        RenderSettings.fogStartDistance = 650f;
        RenderSettings.fogEndDistance = 1900f;

        GameObject sunObject = new GameObject("Dalmatian Afternoon Sun");
        sunObject.transform.SetParent(transform, true);
        sunObject.transform.rotation = Quaternion.Euler(42f, -28f, 0f);
        Light sun = sunObject.AddComponent<Light>();
        sun.type = LightType.Directional;
        sun.intensity = 1.25f;
        sun.color = new Color(1f, 0.91f, 0.78f);

        Camera camera = Camera.main;
        if (camera == null)
        {
            GameObject cameraObject = new GameObject("Main Camera");
            cameraObject.tag = "MainCamera";
            camera = cameraObject.AddComponent<Camera>();
        }

        camera.transform.position = new Vector3(0f, 720f, -880f);
        camera.transform.LookAt(new Vector3(0f, 0f, 0f));
        camera.fieldOfView = 54f;
        camera.nearClipPlane = 0.3f;
        camera.farClipPlane = 2600f;
    }
}
